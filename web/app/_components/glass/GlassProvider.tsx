"use client";

// 1 listener pointermove DUY NHAT toan site (passive + 1 rAF / khung hinh):
//  - specular: ghi --sx / --sy (%) len TAM KINH GAN NHAT dang re (khong ghi :root -> moi tam sang dung vi tri cua no)
//  - "liquid": the [data-glass-interactive] cang bo goc theo goc phan tu gan con tro (<= 6px)
// Tat hoan toan tren cam ung (hover: none) va tang T2/T3. Tab an -> <html data-hidden> dung nen dong.
// IntersectionObserver: .lg-blob chi chay khi dang trong man hinh (data-glass-active).
import { useEffect } from "react";
import { refractSupported, useWallpaperPrefs } from "../../_lib/wallpaper";

const GLASS_SEL = ".lg, .lg-shell, [data-glass]";
const MORPH = 3; // +-3px quanh ban kinh goc -> chenh lech toi da 6px

function baseRadius(el: HTMLElement): number {
  const cached = el.dataset.glassR;
  if (cached) return Number(cached);
  const r = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
  el.dataset.glassR = String(r);
  return r;
}

export default function GlassProvider() {
  // Tuy chon "Kinh khuc xa" (Hinh nen) doi ngay khi nguoi dung bat / tat - tier script da dat gia tri luc tai trang
  const { refract } = useWallpaperPrefs();
  useEffect(() => {
    document.documentElement.dataset.glassRefract = refract && refractSupported() ? "1" : "0";
  }, [refract]);

  useEffect(() => {
    const root = document.documentElement;
    const onVis = () => { if (document.hidden) root.dataset.hidden = "1"; else delete root.dataset.hidden; };
    document.addEventListener("visibilitychange", onVis);

    const io = "IntersectionObserver" in window
      ? new IntersectionObserver((entries) => {
        for (const e of entries) {
          const el = e.target as HTMLElement;
          if (e.isIntersecting) el.dataset.glassActive = "1"; else delete el.dataset.glassActive;
        }
      })
      : null;
    const watched = new WeakSet<Element>();
    const scan = () => document.querySelectorAll(".lg-blob").forEach((el) => { if (io && !watched.has(el)) { watched.add(el); io.observe(el); } });
    scan();
    const mo = io ? new MutationObserver(() => scan()) : null;
    mo?.observe(document.body, { childList: true, subtree: true });

    const tier = root.dataset.glassTier;
    const canTrack = matchMedia("(hover: hover)").matches && tier !== "2" && tier !== "3";
    if (!canTrack) {
      return () => { document.removeEventListener("visibilitychange", onVis); io?.disconnect(); mo?.disconnect(); };
    }

    let frame = 0;
    let last: PointerEvent | null = null;
    let hot: HTMLElement | null = null;
    const clearHot = () => { if (hot) { delete hot.dataset.glassHot; hot = null; } };

    const tick = () => {
      frame = 0;
      const e = last;
      if (!e) return;
      const target = e.target instanceof Element ? e.target : null;
      const glass = target?.closest<HTMLElement>(GLASS_SEL) || null;
      if (glass) {
        const r = glass.getBoundingClientRect();
        const px = ((e.clientX - r.left) / r.width) * 100;
        const py = ((e.clientY - r.top) / r.height) * 100;
        glass.style.setProperty("--sx", `${px.toFixed(1)}%`);
        glass.style.setProperty("--sy", `${py.toFixed(1)}%`);
        if (glass.hasAttribute("data-glass-interactive")) {
          const base = baseRadius(glass);
          const left = px < 50;
          const top = py < 50;
          // goc gan con tro "cang" ra (+), goc doi dien thu lai (-)
          glass.style.setProperty("--lg-r-tl", `${base + (top && left ? MORPH : -MORPH)}px`);
          glass.style.setProperty("--lg-r-tr", `${base + (top && !left ? MORPH : -MORPH)}px`);
          glass.style.setProperty("--lg-r-br", `${base + (!top && !left ? MORPH : -MORPH)}px`);
          glass.style.setProperty("--lg-r-bl", `${base + (!top && left ? MORPH : -MORPH)}px`);
          if (hot !== glass) { clearHot(); hot = glass; glass.dataset.glassHot = "1"; }
        } else clearHot();
      } else clearHot();

    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      last = e;
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const onLeave = () => clearHot();
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVis);
      cancelAnimationFrame(frame);
      io?.disconnect();
      mo?.disconnect();
    };
  }, []);
  return null;
}
