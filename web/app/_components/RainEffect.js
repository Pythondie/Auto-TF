"use client";

// Mua roi nen Desktop - HTML5 Canvas thuan (Zero-Bandwidth: khong anh / video / file nao tai ve).
//  - Hat mua xam bac mo ao, 3 lop do sau (xa: manh, mo, cham; gan: dai, ro, nhanh), gio nghieng nhe.
//  - Tia nuoc nho li ti khi hat gan cham day man hinh.
//  - Hieu nang: so hat theo dien tich man hinh (co tran), DPR toi da 1.5, chi 1 lan stroke / lop / khung,
//    dung han khi tab an (requestAnimationFrame + visibilitychange), toc do theo thoi gian thuc (delta time).
//  - prefers-reduced-motion: ve 1 khung tinh, khong chay hoat anh.
//  - z-index thap nhat (ngay tren nen den, duoi moi noi dung); khong bat chuot.
import { useEffect, useRef } from "react";

const LAYERS = [
  { share: 0.5, len: [7, 13], speed: [380, 520], width: 0.6, alpha: 0.16 }, // xa
  { share: 0.33, len: [12, 20], speed: [560, 760], width: 0.85, alpha: 0.24 }, // giua
  { share: 0.17, len: [18, 30], speed: [820, 1080], width: 1.1, alpha: 0.34 }, // gan
];
const WIND = 0.16; // do nghieng (dx / dy)
const AREA_PER_DROP = 7200; // px^2 CSS moi hat
const MAX_DROPS = 340;
const MAX_SPLASHES = 60;
const rand = (a, b) => a + Math.random() * (b - a);

export default function RainEffect({ className = "" }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d", { alpha: true });
    if (!canvas || !ctx) return undefined;

    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    let w = 0;
    let h = 0;
    let drops = [];
    let splashes = [];
    let raf = 0;
    let last = 0;

    const spawn = (layerIndex, anywhere) => {
      const L = LAYERS[layerIndex];
      return {
        l: layerIndex,
        x: rand(-0.1 * w, w * 1.05),
        y: anywhere ? rand(-h, h) : rand(-h * 0.25, -10),
        len: rand(L.len[0], L.len[1]),
        v: rand(L.speed[0], L.speed[1]),
      };
    };

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const total = Math.min(MAX_DROPS, Math.round((w * h) / AREA_PER_DROP));
      drops = [];
      LAYERS.forEach((L, i) => {
        for (let k = 0; k < Math.round(total * L.share); k++) drops.push(spawn(i, true));
      });
      splashes = [];
      canvas.dataset.drops = String(drops.length);
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = "round";
      for (let i = 0; i < LAYERS.length; i++) {
        const L = LAYERS[i];
        ctx.strokeStyle = `rgba(203, 209, 222, ${L.alpha})`;
        ctx.lineWidth = L.width;
        ctx.beginPath();
        for (const d of drops) {
          if (d.l !== i) continue;
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x - d.len * WIND, d.y - d.len);
        }
        ctx.stroke();
      }
      if (splashes.length) {
        ctx.strokeStyle = "rgba(214, 219, 230, 0.22)";
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        for (const s of splashes) {
          const r = 1.5 + (1 - s.life) * 6;
          ctx.moveTo(s.x - r, s.y);
          ctx.quadraticCurveTo(s.x, s.y - r * 0.9, s.x + r, s.y);
        }
        ctx.stroke();
      }
    }

    function step(dt) {
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        d.y += d.v * dt;
        d.x += d.v * WIND * dt;
        if (d.y - d.len > h) {
          if (d.l === 2 && splashes.length < MAX_SPLASHES && Math.random() < 0.45) {
            splashes.push({ x: d.x, y: h - rand(2, 26), life: 1 });
          }
          drops[i] = spawn(d.l, false);
        }
      }
      for (let i = splashes.length - 1; i >= 0; i--) {
        splashes[i].life -= dt * 3.2;
        if (splashes[i].life <= 0) splashes.splice(i, 1);
      }
    }

    function frame(t) {
      const dt = last ? Math.min(0.05, (t - last) / 1000) : 0; // tab cham / giat -> khong nhay coc
      last = t;
      step(dt);
      draw();
      canvas.dataset.frame = String((Number(canvas.dataset.frame) || 0) + 1);
      raf = requestAnimationFrame(frame);
    }

    const start = () => {
      cancelAnimationFrame(raf);
      last = 0;
      if (reduce?.matches) {
        draw(); // khung tinh
        return;
      }
      if (!document.hidden) raf = requestAnimationFrame(frame);
    };
    const onVisibility = () => (document.hidden ? cancelAnimationFrame(raf) : start());
    let resizeTimer = 0;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => { resize(); start(); }, 120);
    };

    resize();
    start();
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);
    reduce?.addEventListener?.("change", start);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      reduce?.removeEventListener?.("change", start);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      data-testid="rain-canvas"
      className={`pointer-events-none fixed inset-0 -z-[5] h-dvh w-screen ${className}`}
    />
  );
}
