"use client";

// Anh nen toi gian 4K ve len <canvas> co dinh phia sau giao dien.
// Vi sao canvas ma khong phai <img> / background-image: anh nen phu kin man hinh tai SAU khi trang da ranh se bi
// Chrome tinh la phan tu LCP (to nhat, ve muon) -> diem toc do tut. Canvas khong phai ung vien LCP.
// Anh giai ma ngoai luong chinh (img.decode), ve 1 lan + ve lai khi doi kich thuoc cua so -> khong ton CPU khi dung yen.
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

export default function ImageBackground({ src, mono = false, onFail }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !src) return undefined;
    let alive = true;
    let raf = 0;
    const img = new Image();
    img.decoding = "async";
    img.src = wallpaperUrl(src, neededWidth(window.innerWidth, window.innerHeight, window.devicePixelRatio));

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
      img.src = "";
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
