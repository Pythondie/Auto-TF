"use client";

// Nen dong cua Desktop - HTML5 Canvas thuan (zero-bandwidth: khong tai anh / video nao).
// Che do theo theme (bien CSS --rain-mode / --rain-rgb / --rain-alpha, doi ngay khi chuyen theme):
//   rain - mua xam bac 3 lop do sau + tia nuoc (Tro Tan; Huyet Nguyet: mua mau)
//   snow - tuyet roi cham, lac nhe (Bang Gia)
//   dust - bui giay troi lo lung trong anh nen (Co Tu)
// Hieu nang: so hat theo dien tich (co tran), DPR <= 1.5, 1 lan stroke/fill moi lop moi khung,
// chi bat dau khi trinh duyet ranh (sau khi trang hien xong -> khong canh tranh LCP / hydrate),
// dung khi tab an, prefers-reduced-motion: 1 khung tinh. May yeu / man hinh cam ung: gioi han 30 khung/giay
// (mat thuong kho phan biet voi mua, giam nua CPU / GPU + pin).
import { useEffect, useRef } from "react";

const MODES = {
  rain: {
    layers: [
      { share: 0.5, len: [7, 13], speed: [380, 520], width: 0.6, alpha: 0.16 },
      { share: 0.33, len: [12, 20], speed: [560, 760], width: 0.85, alpha: 0.24 },
      { share: 0.17, len: [18, 30], speed: [820, 1080], width: 1.1, alpha: 0.34 },
    ],
    area: 7200, max: 340,
  },
  snow: {
    layers: [
      { share: 0.5, len: [0.6, 1.2], speed: [18, 34], width: 0, alpha: 0.35 },
      { share: 0.33, len: [1.1, 1.8], speed: [30, 52], width: 0, alpha: 0.55 },
      { share: 0.17, len: [1.7, 2.6], speed: [48, 76], width: 0, alpha: 0.75 },
    ],
    area: 9000, max: 260,
  },
  dust: {
    layers: [
      { share: 0.6, len: [0.5, 1.1], speed: [-6, 8], width: 0, alpha: 0.28 },
      { share: 0.4, len: [1, 1.8], speed: [-8, 10], width: 0, alpha: 0.4 },
    ],
    area: 16000, max: 120,
  },
};
const WIND = 0.16;
const MAX_SPLASHES = 60;
const rand = (a, b) => a + Math.random() * (b - a);

function readTheme() {
  const cs = getComputedStyle(document.documentElement);
  const mode = cs.getPropertyValue("--rain-mode").trim();
  return {
    mode: MODES[mode] ? mode : "rain",
    rgb: cs.getPropertyValue("--rain-rgb").trim() || "206 200 190",
    alpha: Number(cs.getPropertyValue("--rain-alpha")) || 1,
  };
}

export default function RainEffect({ className = "" }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d", { alpha: true });
    if (!canvas || !ctx) return undefined;

    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    let theme = readTheme();
    let cfg = MODES[theme.mode];
    let w = 0;
    let h = 0;
    let drops = [];
    let splashes = [];
    let raf = 0;
    let last = 0;
    let time = 0;
    const lowEnd = (navigator.hardwareConcurrency || 8) <= 4 || Boolean(window.matchMedia?.("(pointer: coarse)").matches);
    const minFrame = lowEnd ? 1000 / 30 - 2 : 0;

    const spawn = (layerIndex, anywhere) => {
      const L = cfg.layers[layerIndex];
      return {
        l: layerIndex,
        x: rand(-0.1 * w, w * 1.05),
        y: anywhere || theme.mode === "dust" ? rand(-10, h) : rand(-h * 0.25, -10),
        len: rand(L.len[0], L.len[1]),
        v: rand(L.speed[0], L.speed[1]),
        p: Math.random() * Math.PI * 2, // pha lac (tuyet / bui)
      };
    };

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const total = Math.min(cfg.max, Math.round((w * h) / cfg.area));
      drops = [];
      cfg.layers.forEach((L, i) => {
        for (let k = 0; k < Math.round(total * L.share); k++) drops.push(spawn(i, true));
      });
      splashes = [];
      canvas.dataset.drops = String(drops.length);
      canvas.dataset.mode = theme.mode;
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < cfg.layers.length; i++) {
        const L = cfg.layers[i];
        const color = `rgb(${theme.rgb} / ${L.alpha * theme.alpha})`;
        ctx.beginPath();
        if (theme.mode === "rain") {
          ctx.lineCap = "round";
          ctx.strokeStyle = color;
          ctx.lineWidth = L.width;
          for (const d of drops) {
            if (d.l !== i) continue;
            ctx.moveTo(d.x, d.y);
            ctx.lineTo(d.x - d.len * WIND, d.y - d.len);
          }
          ctx.stroke();
        } else {
          ctx.fillStyle = color;
          for (const d of drops) {
            if (d.l !== i) continue;
            ctx.moveTo(d.x + d.len, d.y);
            ctx.arc(d.x, d.y, d.len, 0, Math.PI * 2);
          }
          ctx.fill();
        }
      }
      if (splashes.length) {
        ctx.strokeStyle = `rgb(${theme.rgb} / ${0.22 * theme.alpha})`;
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
      time += dt;
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        if (theme.mode === "rain") {
          d.y += d.v * dt;
          d.x += d.v * WIND * dt;
          if (d.y - d.len > h) {
            if (d.l === 2 && splashes.length < MAX_SPLASHES && Math.random() < 0.45) splashes.push({ x: d.x, y: h - rand(2, 26), life: 1 });
            drops[i] = spawn(d.l, false);
          }
        } else if (theme.mode === "snow") {
          d.y += d.v * dt;
          d.x += Math.sin(time * 0.8 + d.p) * 18 * dt + 6 * dt;
          if (d.y - d.len > h || d.x > w + 20) drops[i] = spawn(d.l, false);
        } else { // dust: troi lo lung, quay vong cham
          d.y += d.v * dt + Math.sin(time * 0.35 + d.p) * 4 * dt;
          d.x += Math.cos(time * 0.25 + d.p) * 5 * dt;
          if (d.y < -10 || d.y > h + 10 || d.x < -20 || d.x > w + 20) drops[i] = spawn(d.l, true);
        }
      }
      for (let i = splashes.length - 1; i >= 0; i--) {
        splashes[i].life -= dt * 3.2;
        if (splashes[i].life <= 0) splashes.splice(i, 1);
      }
    }

    function frame(t) {
      raf = requestAnimationFrame(frame);
      if (last && t - last < minFrame) return; // bo khung (gioi han 30 fps)
      const dt = last ? Math.min(0.05, (t - last) / 1000) : 0;
      last = t;
      step(dt);
      draw();
    }

    const start = () => {
      cancelAnimationFrame(raf);
      last = 0;
      if (reduce?.matches) {
        draw();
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
    const onTheme = () => {
      // doi bien CSS xong o khung ke tiep (View Transition) -> doc lai
      requestAnimationFrame(() => {
        theme = readTheme();
        cfg = MODES[theme.mode];
        resize();
        start();
      });
    };

    // LazyRain da cho trinh duyet ranh moi tai module nay -> bat dau ngay
    resize();
    start();

    window.addEventListener("resize", onResize);
    window.addEventListener("atf:theme", onTheme);
    document.addEventListener("visibilitychange", onVisibility);
    reduce?.addEventListener?.("change", start);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("atf:theme", onTheme);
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
