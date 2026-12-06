// Ve san mau thanh anh SVG tinh (filter "uot" nam trong anh). Ly do: filter SVG song bi tinh lai moi khung hinh khi
// noi dung dong -> khung toi 120 Hz bi rot khung. Anh SVG chi raster 1 lan; chuyen dong con lai la transform / opacity
// / clip (GPU) -> muot. Don vi: khung la 70 x 120 (lib/blood-plan).
import { VB_H, VB_W } from "./blood-plan.js";

const BLOOD = "#760606";
const DEEP = "#640505";

/** gooey (blur + nguong alpha) -> mep sam (mau mong / kho truoc) -> bong uot (feSpecularLighting). */
function filter(x, y, w, h) {
  return `<filter id="w" filterUnits="userSpaceOnUse" x="${x}" y="${y}" width="${w}" height="${h}" color-interpolation-filters="sRGB">`
    + '<feGaussianBlur in="SourceGraphic" stdDeviation="0.55" result="b"/>'
    + '<feColorMatrix in="b" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 16 -6" result="g"/>'
    + '<feGaussianBlur in="g" stdDeviation="0.9" result="h"/>'
    + '<feColorMatrix in="h" type="matrix" values="0 0 0 0 0.12  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.5 1.15" result="e"/>'
    + '<feComposite in="e" in2="g" operator="in" result="rim"/>'
    + '<feComposite in="rim" in2="g" operator="over" result="gd"/>'
    + '<feSpecularLighting in="h" surfaceScale="2.6" specularConstant="1.1" specularExponent="28" lighting-color="#fff" result="sp"><fePointLight x="14" y="-30" z="40"/></feSpecularLighting>'
    + '<feComposite in="sp" in2="g" operator="in" result="si"/>'
    + '<feComposite in="gd" in2="si" operator="arithmetic" k1="0" k2="1" k3="0.55" k4="0"/>'
    + "</filter>";
}
const open = (x, y, w, h) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w * 4}" height="${h * 4}">`;

/** Duong vet cao hoi lech (giay rach khong thang tap). */
export function cutPath(c, axis, j = 0) {
  const mx = (c.x1 + c.x2) / 2 + (axis === "v" ? j : 0);
  const my = (c.y1 + c.y2) / 2 + (axis === "h" ? j : 0);
  return `M${c.x1.toFixed(2)} ${c.y1.toFixed(2)} Q${mx.toFixed(2)} ${my.toFixed(2)} ${c.x2.toFixed(2)} ${c.y2.toFixed(2)}`;
}

/** Ca la: mau tham vao giay quanh vet cao + vet quet dut quang + hat ri. */
export function cutsSvg(plan) {
  const soak = plan.cuts.map((c) => `<path d="${cutPath(c, "")}" fill="none" stroke="#7a1010" stroke-width="2.6" stroke-linecap="round"/>`).join("");
  const smears = plan.smears.map((m) => `<path d="${m.d}" fill="${BLOOD}"/>`).join("");
  const beads = plan.beads.map((b) => `<circle cx="${b.x}" cy="${b.y}" r="${b.r}" fill="${BLOOD}"/>`).join("");
  return `${open(0, 0, VB_W, VB_H)}<defs>${filter(-6, -6, VB_W + 12, VB_H + 12)}</defs><g opacity="0.24">${soak}</g><g filter="url(#w)">${smears}${beads}</g></svg>`;
}

/** 1 dong chay: khung hep om sat dong; dau phinh tron o cuoi (day khung). Day hon o 28% dau (gan nguon). */
export function rivuletSvg(r) {
  const xs = r.pts.map((p) => p[0]);
  const x = Math.floor(Math.min(...xs) - 3);
  const y = Math.floor(r.y0 - 2);
  const w = Math.ceil(Math.max(...xs) + 3) - x;
  const h = Math.ceil(r.y1 + 3) - y;
  const svg = `${open(x, y, w, h)}<defs>${filter(x, y, w, h)}</defs><g filter="url(#w)">`
    + `<path d="${r.d}" fill="none" stroke="${BLOOD}" stroke-width="${r.w}" stroke-linecap="round" stroke-linejoin="round"/>`
    + `<path d="${r.d}" pathLength="1" stroke-dasharray="0.28 2" fill="none" stroke="${BLOOD}" stroke-width="${(r.w * 1.45).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`
    + `<circle cx="${r.x1}" cy="${r.y1}" r="${(r.w * 0.95 + 0.3).toFixed(2)}" fill="${BLOOD}"/>`
    + (r.y1 >= VB_H ? `<ellipse cx="${r.x1}" cy="${VB_H - 0.4}" rx="2.8" ry="1.7" fill="${DEEP}"/>` : "")
    + "</g></svg>";
  return { svg, box: { x, y, w, h } };
}

/** Mau trong ranh luc dang cao: 3 lop ngan dan (dam o dau vet, manh o cuoi) + giot o diem cam mong. */
export function clawSvg(cuts, axis, seed) {
  const jit = (k) => { const v = Math.sin((seed + k) * 127.1 + 311.7) * 43758.5453; return (v - Math.floor(v) - 0.5) * 1.6; };
  const body = cuts.map((c, k) => {
    const d = cutPath(c, axis, jit(k));
    return [[1.9, 0.5], [1.35, 0.8], [0.95, 1]]
      .map(([w, len]) => `<path d="${d}" pathLength="1" stroke-dasharray="${len} 2" fill="none" stroke="${BLOOD}" stroke-width="${w}" stroke-linecap="round"/>`)
      .join("") + `<circle cx="${c.x1.toFixed(2)}" cy="${c.y1.toFixed(2)}" r="1.9" fill="${BLOOD}"/>`;
  }).join("");
  return `${open(0, 0, VB_W, VB_H)}<defs>${filter(-6, -6, VB_W + 12, VB_H + 12)}</defs><g filter="url(#w)">${body}</g></svg>`;
}

export const dataUri = (svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
