"use client";

// GlassNav - thanh dieu huong kinh dinh tren; cuon xuong -> "co lai" (lop phu dac dan + nhich len 2px).
// KHONG khuc xa vien: thanh rong dinh tren phai blur lai noi dung cuon ben duoi MOI khung - them lop khuc xa = gap doi.
// Trinh duyet co scroll-timeline: thuan CSS (glass.css). Con lai: 1 listener scroll passive + rAF dat data-condensed.
import { useEffect, useRef } from "react";
import { glassClass } from "./GlassSurface";

export default function GlassNav({ label, className = "", children, ...props }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || (typeof CSS !== "undefined" && CSS.supports?.("animation-timeline: scroll()"))) return undefined;
    let frame = 0;
    const update = () => {
      frame = 0;
      if (window.scrollY > 24) el.dataset.condensed = ""; else delete el.dataset.condensed;
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); cancelAnimationFrame(frame); };
  }, []);
  return (
    <nav ref={ref} aria-label={label} data-glass="" className={`lg-nav ${glassClass({ level: 2, radius: "pill" })} ${className}`} {...props}>
      <span aria-hidden="true" className="lg-nav-dense" />
      {children}
    </nav>
  );
}
