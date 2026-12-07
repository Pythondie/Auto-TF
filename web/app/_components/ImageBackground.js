"use client";

// Anh nen toi gian 4K ve len <canvas> co dinh phia sau giao dien.
// Vi sao canvas ma khong phai <img> / background-image: anh nen phu kin man hinh tai SAU khi trang da ranh se bi
// Chrome tinh la phan tu LCP (to nhat, ve muon) -> diem toc do tut. Canvas khong phai ung vien LCP.
// Trinh duyet ho tro OffscreenCanvas (Chrome / Edge / Firefox / Safari 17+): tai + giai ma + ve trong Web Worker
// (wallpaper.worker.js) -> luong chinh khong ton gi. Con lai: giai ma ngoai luong chinh (img.decode) roi ve 1 lan.
// Ve lai khi doi kich thuoc cua so -> khong ton CPU khi dung yen.
import { useEffect, useRef } from "react";
import { neededWidth, wallpaperUrl } from "@/lib/wallpapers";

function drawCover(canvas, img) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(window.innerWidth * dpr);
  const h = Math.round(window.innerHeight * dpr);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return false;
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * s;
  const dh = img.naturalHeight * s;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  // Lop toi rat nhe (dam hon o day - noi co Dock) -> chu / icon trang van doc ro tren anh sang
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "rgba(0,0,0,0.18)");
  g.addColorStop(0.55, "rgba(0,0,0,0.12)");
  g.addColorStop(1, "rgba(0,0,0,0.42)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  return true;
}

const WORKERS = new WeakMap(); // canvas -> { worker, kill }

/** OffscreenCanvas + createImageBitmap trong worker. Canvas da chuyen giao 1 lan thi khong dung lai duoc (key={src}). */
function offscreenOk(canvas) {
  return typeof canvas.transferControlToOffscreen === "function" && typeof Worker === "function"
    && typeof OffscreenCanvas === "function" && typeof createImageBitmap === "function";
}

export default function ImageBackground({ src, mono = false, onFail }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !src) return undefined;
    let alive = true;
    let raf = 0;
    const url = wallpaperUrl(src, neededWidth(window.innerWidth, window.innerHeight, window.devicePixelRatio));
    const size = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      return { w: Math.round(window.innerWidth * dpr), h: Math.round(window.innerHeight * dpr) };
    };

    if (WORKERS.has(canvas) || offscreenOk(canvas)) {
      // Canvas chi chuyen giao duoc 1 lan: effect chay lai tren cung canvas (StrictMode) -> dung lai worker cu
      let worker = WORKERS.get(canvas)?.worker || null;
      clearTimeout(WORKERS.get(canvas)?.kill);
      try {
        if (!worker) {
          worker = new Worker(new URL("./wallpaper.worker.js", import.meta.url));
          const off = canvas.transferControlToOffscreen();
          worker.postMessage({ canvas: off, url, ...size() }, [off]);
          WORKERS.set(canvas, { worker });
        }
        worker.onmessage = (e) => {
          if (!alive) return;
          if (e.data?.ok) canvas.dataset.on = "";
          else onFail?.();
        };
        worker.onerror = () => { if (alive) onFail?.(); };
      } catch {
        worker?.terminate();
        worker = null;
        WORKERS.delete(canvas);
      }
      if (worker) {
        const onResize = () => {
          cancelAnimationFrame(raf);
          raf = requestAnimationFrame(() => worker.postMessage(size()));
        };
        window.addEventListener("resize", onResize, { passive: true });
        return () => {
          alive = false;
          cancelAnimationFrame(raf);
          window.removeEventListener("resize", onResize);
          const entry = WORKERS.get(canvas);
          if (entry) entry.kill = setTimeout(() => { worker.terminate(); WORKERS.delete(canvas); }, 0);
        };
      }
    }

    const img = new Image();
    img.decoding = "async";
    img.src = url;

    const paint = () => {
      if (!alive || !img.naturalWidth) return;
      if (drawCover(canvas, img)) canvas.dataset.on = "";
      else onFail?.();
    };
    img.decode().then(paint, () => { if (alive) onFail?.(); });

    const onResize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(paint);
    };
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, [src, onFail]);

  return (
    <canvas
      key={src}
      ref={ref}
      aria-hidden="true"
      data-testid="image-wallpaper"
      className={`pointer-events-none fixed inset-0 -z-10 size-full opacity-0 transition-[opacity,filter] duration-700 data-[on]:opacity-100 ${mono ? "grayscale" : ""}`}
    />
  );
}
