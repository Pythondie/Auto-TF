"use client";

// Bo may chuyen dong trang chu (khong thu vien): 1 vong rAF chi chay khi dang cuon / vat the chua lang.
//  - Cong bat: html[data-fx="on"] CHI khi JS chay + khong giam chuyen dong + khong may yeu (glass tier 3) + nguoi dung
//    khong bam "Dừng hiệu ứng" (html[data-motion="paused"]). Thieu cong -> home.css khong an gi, khong ghim, khong scrub.
//  - Scrub theo vi tri cuon: vat the Nguyet thuc (vi tri / scale / xoay / do ro theo chuong, lam muot quan tinh),
//    hero troi + mo khi cuon qua, chu loi sam sang dan tung tu, chuong "Một ngày" ghim + bien hinh, the xep chong lun
//    xuong khi the sau phu len, marquee troi theo cuon, vong tien trinh tren logo.
//  - Hien dan (reveal) bang IntersectionObserver + LUOI AN TOAN: dung cuon ma muc nao da vao sau trong man hinh van
//    chua hien -> hien ngay. Chi ghi bien CSS / class qua CSSOM (hop CSP, khong inline style tu server).
//  - Moi khung: DOC het vi tri truoc roi moi GHI (khong layout thrash).
import { useEffect } from "react";
import { ECLIPSE, ECLIPSE_MOBILE, SHAPES } from "./content";
import { easeInOut, lerpPoints, pathOf, shapePoints } from "@/lib/home-shapes";

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t) => t * t * (3 - 2 * t);
const KEYS = ["x", "y", "s", "r", "o"];

/** Cong bat hieu ung (dung chung cho Cursor, CountUp). */
export function fxAllowed() {
  if (typeof window === "undefined") return false;
  const html = document.documentElement;
  return !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches && html.dataset.glassTier !== "3" && html.dataset.motion !== "paused";
}

export default function useHomeFx(rootRef) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const html = document.documentElement;
    html.dataset.home = "";
    const shapes = SHAPES.map((s) => shapePoints(s, 96));

    let on = false;
    let raf = 0;
    let io = null;
    let idle = 0;
    let last = 0;
    let lay = null; // vi tri da do (do lai khi resize / doi kich thuoc noi dung)
    const cur = { ...ECLIPSE.hero };

    const measure = () => {
      const y = window.scrollY;
      const box = (el) => { const r = el.getBoundingClientRect(); return { top: r.top + y, h: r.height }; };
      const cards = [...root.querySelectorAll("[data-card]")];
      const pin = root.querySelector("[data-pin]");
      const hero = root.querySelector("[data-hero]");
      const marquee = root.querySelector("[data-marquee]");
      const scrubs = [...root.querySelectorAll("[data-scrub]")];
      lay = {
        eclipse: root.querySelector("[data-eclipse]"),
        hero, pin, cards, marquee, scrubs,
        shape: pin ? [...pin.querySelectorAll("[data-shape]")] : [],
        steps: pin ? [...pin.querySelectorAll("[data-step-i]")] : [],
        vh: window.innerHeight,
        mobile: window.innerWidth < 768,
        secs: [...root.querySelectorAll("[data-ec]")].map((el) => ({ name: el.dataset.ec, ...box(el) })),
        heroBox: hero ? box(hero) : null,
        mqBox: marquee ? box(marquee) : null,
        scrubBox: scrubs.map(box),
        pinBox: pin ? box(pin) : null,
        stick: cards.map((c) => parseFloat(getComputedStyle(c).top) || 0),
        max: Math.max(1, html.scrollHeight - window.innerHeight),
      };
    };

    /** Trang thai vat the muc tieu: giu trang thai chuong dang o giua man hinh, chuyen sang chuong sau o 45% cuoi. */
    const eclipseTarget = (y) => {
      const map = lay.mobile ? ECLIPSE_MOBILE : ECLIPSE;
      const secs = lay.secs;
      if (!secs.length) return map.hero;
      const c = y + lay.vh * 0.5;
      let i = 0;
      for (let k = 0; k < secs.length; k++) if (secs[k].top <= c) i = k;
      const s = secs[i];
      const a = map[s.name] || map.hero;
      const next = secs[i + 1];
      const b = next ? map[next.name] || a : a;
      // Doan tu dau chuong nay toi dau chuong sau (bao ca dai marquee giua 2 chuong)
      const span = next ? next.top - s.top : s.h;
      const t = smooth(clamp(((c - s.top) / Math.max(1, span) - 0.55) / 0.45));
      const out = {};
      for (const k of KEYS) out[k] = a[k] + (b[k] - a[k]) * t;
      return out;
    };

    const frame = (now) => {
      raf = 0;
      if (!on || !lay) return;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60);
      last = now;
      const y = window.scrollY;
      const vh = lay.vh;

      // ---- DOC ----
      const cardTops = lay.cards.map((c) => c.getBoundingClientRect().top);

      // ---- GHI ----
      // 1) Vat the trung tam: quan tinh theo thoi gian thuc (giong nhau o 60/120Hz)
      let moving = false;
      if (lay.eclipse) {
        const tgt = eclipseTarget(y);
        const k = 1 - Math.exp(-dt * 5.5);
        for (const key of KEYS) {
          const d = tgt[key] - cur[key];
          cur[key] += d * k;
          if (Math.abs(d) > 0.01) moving = true;
        }
        const st = lay.eclipse.style;
        st.setProperty("--ex", cur.x.toFixed(2));
        st.setProperty("--ey", cur.y.toFixed(2));
        st.setProperty("--es", cur.s.toFixed(3));
        st.setProperty("--er", cur.r.toFixed(2));
        st.setProperty("--eo", cur.o.toFixed(3));
      }

      // 2) Hero troi len + mo khi cuon qua
      if (lay.hero && lay.heroBox) lay.hero.style.setProperty("--hp", clamp(y / (lay.heroBox.h * 0.85)).toFixed(3));

      // 3) Chu sang dan tung tu (loi sam)
      lay.scrubs.forEach((el, i) => {
        const b = lay.scrubBox[i];
        el.style.setProperty("--p", clamp((y + vh * 0.85 - b.top) / (vh * 0.5 + b.h * 0.7)).toFixed(3));
      });

      // 4) Chuong ghim "Một ngày": buoc dang hien + bien hinh o 38% cuoi moi buoc
      if (lay.pin && lay.pinBox) {
        const n = shapes.length;
        const p = clamp((y - lay.pinBox.top) / Math.max(1, lay.pinBox.h - vh));
        const f = p * n;
        const idx = Math.min(n - 1, Math.floor(f));
        const local = f - idx;
        lay.pin.style.setProperty("--pp", p.toFixed(4));
        if (lay.pin.dataset.step !== String(idx)) {
          lay.pin.dataset.step = String(idx);
          lay.steps.forEach((s) => s.classList.toggle("is-active", s.dataset.stepI === String(idx)));
        }
        const m = idx < n - 1 ? easeInOut(clamp((local - 0.62) / 0.38)) : 0;
        const d = pathOf(lerpPoints(shapes[idx], shapes[Math.min(n - 1, idx + 1)], m));
        lay.shape.forEach((el) => el.setAttribute("d", d));
        lay.pin.style.setProperty("--pm", m.toFixed(3));
      }

      // 5) The xep chong: the truoc lun xuong + toi dan khi the sau truot len phu
      lay.cards.forEach((card, i) => {
        if (i === lay.cards.length - 1) return;
        const k = clamp((vh - cardTops[i + 1]) / Math.max(1, vh - lay.stick[i + 1]));
        card.style.setProperty("--k", k.toFixed(3));
      });

      // 6) Marquee troi theo cuon (gioi han, khong lo dau day) + tien trinh cuon (logo + vach phai)
      if (lay.marquee && lay.mqBox) lay.marquee.style.setProperty("--mq", (clamp((y + vh - lay.mqBox.top) / (vh + lay.mqBox.h)) * 360).toFixed(1));
      root.style.setProperty("--sp", clamp(y / lay.max).toFixed(4));

      if (moving) raf = requestAnimationFrame(frame);
      else last = 0;
    };
    const kick = () => { if (on && !raf) raf = requestAnimationFrame(frame); };

    // Hien dan + luoi an toan
    const reveal = (el) => el.classList.add("is-in");
    const safety = () => {
      const vh = window.innerHeight;
      for (const el of root.querySelectorAll("[data-rv]:not(.is-in)")) {
        const r = el.getBoundingClientRect();
        // Chi muc da vao sau trong man hinh (khong lay muc vua nho len o mep duoi -> van thay hieu ung khi cuon tiep)
        if (r.height > 0 && r.top < vh * 0.7 && r.bottom > 0) reveal(el);
      }
    };
    const onScroll = () => {
      kick();
      clearTimeout(idle);
      idle = setTimeout(safety, 450);
    };
    const onResize = () => { measure(); kick(); };
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(onResize) : null;

    const start = () => {
      if (on) return;
      const items = [...root.querySelectorAll("[data-rv]")];
      // Chi so tu (so le) cho chu tach tu + chu scrub - ghi qua CSSOM
      for (const el of items) el.querySelectorAll(".rv-w").forEach((w, i) => w.style.setProperty("--i", String(i)));
      for (const el of root.querySelectorAll("[data-scrub]")) {
        const words = el.querySelectorAll(".rv-w");
        el.style.setProperty("--n", String(words.length || 1));
        words.forEach((w, i) => w.style.setProperty("--i", String(i)));
      }
      const vh = window.innerHeight;
      for (const el of items) if (el.getBoundingClientRect().top < vh * 0.9) reveal(el); // dang thay -> hien ngay
      on = true;
      html.dataset.fx = "on";
      if ("IntersectionObserver" in window) {
        io = new IntersectionObserver((entries) => {
          for (const e of entries) if (e.isIntersecting) { reveal(e.target); io.unobserve(e.target); }
        }, { rootMargin: "0px 0px -12% 0px" });
        for (const el of items) if (!el.classList.contains("is-in")) io.observe(el);
      } else items.forEach(reveal);
      // Do sau khi data-fx doi bo cuc (chuong ghim cao 5 man hinh)
      requestAnimationFrame(() => {
        if (!on) return;
        measure();
        Object.assign(cur, eclipseTarget(window.scrollY));
        kick();
      });
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", onResize);
      ro?.observe(root);
    };
    const stop = () => {
      if (!on) return;
      on = false;
      delete html.dataset.fx;
      cancelAnimationFrame(raf);
      raf = 0;
      io?.disconnect();
      io = null;
      ro?.disconnect();
      clearTimeout(idle);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      root.querySelectorAll("[data-rv]").forEach(reveal);
    };
    const decide = () => (fxAllowed() ? start() : stop());

    decide();
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    mq?.addEventListener?.("change", decide);
    const mo = new MutationObserver(decide);
    mo.observe(html, { attributes: true, attributeFilter: ["data-motion", "data-glass-tier"] });
    return () => {
      mo.disconnect();
      mq?.removeEventListener?.("change", decide);
      stop();
      delete html.dataset.home;
    };
  }, [rootRef]);
}
