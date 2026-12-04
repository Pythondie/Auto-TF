"use client";

// Kinh khuc xa "giot nuoc" (Liquid Glass kieu macOS 26) cho 1 phan tu:
//   backdrop-filter: url(#svg-filter) blur() saturate()
//   - SVG filter rieng cho phan tu: feImage = ban do dich chuyen (displacement map) ve bang canvas dung kich thuoc
//     + bo goc cua phan tu -> chi vung VIEN (bezel) bi be cong vao trong, giua trong suot nhu giot nuoc;
//   - tach 3 kenh R/G/B voi do lech hoi khac nhau -> vien co sac cau vong rat nhe (tan sac nhu kinh that).
// CHI dung cho phan tu nho, khong cuon, khong chua iframe/video (Dock): Chrome GPU co the lam mo ca noi dung con
// cua phan tu (da gap o cua so Dien thoai ao) -> tu tat neu phat hien iframe / video ben trong.
// Chi bat tren Chromium (xem refractSupported) + khi nguoi dung de bat (He thong > Hinh nen & kinh).
// CSP: style ghi qua CSSOM (el.style.setProperty), SVG tao bang DOM API -> hop nonce, khong can 'unsafe-inline'.
// Hieu nang: ban do ve o 1/2 do phan giai (gradient muot), cache theo kich thuoc; khi phan tu doi co lien tuc
// (Dock phong to) chi keo gian ban do cu, ve lai sau 140ms yen lang.
import { useEffect } from "react";
import { refractSupported, useWallpaperPrefs } from "../_lib/wallpaper";

const NS = "http://www.w3.org/2000/svg";
let defsEl = null;
let seq = 0;
const maps = new Map(); // "w:h:r:b" -> data URL (gioi han 32 muc)

function defs() {
  if (defsEl?.isConnected) return defsEl;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.setAttribute("class", "lg-defs");
  defsEl = document.createElementNS(NS, "defs");
  svg.appendChild(defsEl);
  document.body.appendChild(svg);
  return defsEl;
}

/** Ban do dich chuyen: R/G = 128 + huong phap tuyen (ra ngoai) * do manh; ngoai vien = 128 (dung yen). */
export function displacementMap(w, h, r, bezel) {
  const key = `${w}:${h}:${r}:${bezel}`;
  const hit = maps.get(key);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(w, h);
  const data = img.data;
  const hw = w / 2, hh = h / 2;
  const rr = Math.min(r, hw, hh);
  for (let y = 0; y < h; y++) {
    const py = y + 0.5 - hh;
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - hw;
      // SDF hinh chu nhat bo goc (am = ben trong)
      const qx = Math.abs(px) - (hw - rr);
      const qy = Math.abs(py) - (hh - rr);
      const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
      const outer = Math.hypot(ox, oy);
      const sdf = outer + Math.min(Math.max(qx, qy), 0) - rr;
      const inside = -sdf;
      let nx = 0, ny = 0, m = 0;
      if (inside > 0 && inside < bezel) {
        if (qx > 0 && qy > 0) { nx = (ox / outer) * Math.sign(px); ny = (oy / outer) * Math.sign(py); }
        else if (qx > qy) nx = Math.sign(px);
        else ny = Math.sign(py);
        const t = 1 - inside / bezel; // 1 o mep -> 0 o trong
        m = t * t * (1.6 - 0.6 * t); // cong nhu mat cat thau kinh loi
      }
      const i = (y * w + x) * 4;
      data[i] = 128 + Math.round(nx * m * 127);
      data[i + 1] = 128 + Math.round(ny * m * 127);
      data[i + 2] = 128;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const url = canvas.toDataURL("image/png");
  if (maps.size >= 32) maps.delete(maps.keys().next().value);
  maps.set(key, url);
  return url;
}

function radiusOf(el, w, h) {
  const raw = getComputedStyle(el).borderTopLeftRadius || "0";
  const v = parseFloat(raw) || 0;
  const px = raw.trim().endsWith("%") ? (v / 100) * Math.min(w, h) : v;
  return Math.min(px, w / 2, h / 2);
}

const CHANNELS = [
  ["R", 1, "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"],
  ["G", 1.06, "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"],
  ["B", 1.12, "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"],
];

function buildFilter(id) {
  const f = document.createElementNS(NS, "filter");
  f.setAttribute("id", id);
  f.setAttribute("filterUnits", "userSpaceOnUse");
  f.setAttribute("primitiveUnits", "userSpaceOnUse");
  f.setAttribute("color-interpolation-filters", "sRGB");
  f.setAttribute("x", "0");
  f.setAttribute("y", "0");
  const map = document.createElementNS(NS, "feImage");
  map.setAttribute("result", "map");
  map.setAttribute("preserveAspectRatio", "none");
  map.setAttribute("x", "0");
  map.setAttribute("y", "0");
  f.appendChild(map);
  const disps = [];
  for (const [c, k, matrix] of CHANNELS) {
    const d = document.createElementNS(NS, "feDisplacementMap");
    d.setAttribute("in", "SourceGraphic");
    d.setAttribute("in2", "map");
    d.setAttribute("xChannelSelector", "R");
    d.setAttribute("yChannelSelector", "G");
    d.setAttribute("result", `d${c}`);
    d.dataset.k = String(k);
    const cm = document.createElementNS(NS, "feColorMatrix");
    cm.setAttribute("in", `d${c}`);
    cm.setAttribute("type", "matrix");
    cm.setAttribute("values", matrix);
    cm.setAttribute("result", `c${c}`);
    f.append(d, cm);
    disps.push(d);
  }
  const rg = document.createElementNS(NS, "feComposite");
  rg.setAttribute("in", "cR");
  rg.setAttribute("in2", "cG");
  rg.setAttribute("operator", "arithmetic");
  rg.setAttribute("k2", "1");
  rg.setAttribute("k3", "1");
  rg.setAttribute("result", "cRG");
  const rgb = document.createElementNS(NS, "feComposite");
  rgb.setAttribute("in", "cRG");
  rgb.setAttribute("in2", "cB");
  rgb.setAttribute("operator", "arithmetic");
  rgb.setAttribute("k2", "1");
  rgb.setAttribute("k3", "1");
  f.append(rg, rgb);
  return { f, map, disps };
}

/**
 * @param {import("react").RefObject<HTMLElement>} ref
 * @param {{ blur?: number, saturate?: number, strength?: number, clear?: boolean, enabled?: boolean }} opts
 *   blur: px lam mo SAU khi khuc xa (giot nuoc trong: 2-4, the co chu: 8-12) · strength: he so do be cong
 *   clear: them lop .lg-clear (nen gan trong suot + bong trong day hon) de thay ro khuc xa
 */
export default function useLiquidRefraction(ref, { blur = 3, saturate = 1.8, strength = 1, clear = true, enabled = true } = {}) {
  const { refract } = useWallpaperPrefs();
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled || !refract || !refractSupported()) return undefined;
    if (el.querySelector("iframe, video")) return undefined;
    const id = `lg-refract-${++seq}`;
    const { f, map, disps } = buildFilter(id);
    defs().appendChild(f);
    let size = { w: 0, h: 0 };
    let timer = 0;
    let painted = "";

    const paint = () => {
      timer = 0;
      const { w, h } = size;
      if (w < 8 || h < 8) return;
      const r = radiusOf(el, w, h);
      const bezel = Math.round(Math.min(Math.max(Math.min(w, h) * 0.26, 8), 30));
      const s = 2; // ban do o 1/2 do phan giai
      const key = `${w}:${h}:${Math.round(r)}:${bezel}`;
      if (key === painted) return;
      painted = key;
      map.setAttribute("href", displacementMap(Math.ceil(w / s), Math.ceil(h / s), Math.round(r / s), Math.max(4, Math.round(bezel / s))));
      const scale = -bezel * 1.5 * strength; // am: lay mau tu phia trong (backdrop chi co trong khung phan tu)
      for (const d of disps) d.setAttribute("scale", (scale * Number(d.dataset.k)).toFixed(2));
    };

    const resize = (w, h) => {
      w = Math.round(w);
      h = Math.round(h);
      if (w === size.w && h === size.h) return;
      const first = size.w === 0;
      size = { w, h };
      for (const n of [f, map]) { n.setAttribute("width", String(w)); n.setAttribute("height", String(h)); }
      clearTimeout(timer);
      if (first) paint();
      else timer = setTimeout(paint, 140);
    };

    const ro = new ResizeObserver(([entry]) => {
      const box = entry.borderBoxSize?.[0];
      if (box) resize(box.inlineSize, box.blockSize);
      else resize(el.offsetWidth, el.offsetHeight);
    });
    resize(el.offsetWidth, el.offsetHeight);
    ro.observe(el);

    const value = `url(#${id}) blur(${blur}px) saturate(${saturate})`;
    el.style.setProperty("backdrop-filter", value);
    el.style.setProperty("-webkit-backdrop-filter", value);
    if (clear) el.classList.add("lg-clear");
    el.dataset.refract = "on";

    return () => {
      ro.disconnect();
      clearTimeout(timer);
      el.style.removeProperty("backdrop-filter");
      el.style.removeProperty("-webkit-backdrop-filter");
      el.classList.remove("lg-clear");
      delete el.dataset.refract;
      f.remove();
    };
  }, [ref, enabled, refract, blur, saturate, strength, clear]);
}
