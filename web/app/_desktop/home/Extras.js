"use client";

// Chi tiet nho cua trang chu: con tro tuy bien (desktop), so dem len, gio song.
import { useEffect, useRef, useState } from "react";
import { fxAllowed } from "./useHomeFx";

/**
 * Con tro tuy bien (chi chuot that - pointer: fine - va khi bat hieu ung): cham trang + vong theo sau co quan tinh,
 * mix-blend-mode: difference (dao mau tren nen trang / den), phong to khi tro vao lien ket / nut. Con tro he thong
 * VAN GIU nguyen (khong lam kho bam); an khi con tro roi cua so hoac khi tat hieu ung.
 */
export function Cursor() {
  const dot = useRef(null);
  const ring = useRef(null);
  useEffect(() => {
    if (!window.matchMedia?.("(pointer: fine)").matches) return undefined;
    const html = document.documentElement;
    html.dataset.cursor = "";
    const p = { x: -100, y: -100 }, r = { x: -100, y: -100 };
    let raf = 0, hot = false, scale = 1;
    const step = () => {
      raf = 0;
      if (!fxAllowed()) return;
      r.x += (p.x - r.x) * 0.2;
      r.y += (p.y - r.y) * 0.2;
      scale += ((hot ? 1.9 : 1) - scale) * 0.2;
      if (dot.current) dot.current.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
      if (ring.current) ring.current.style.transform = `translate3d(${r.x}px, ${r.y}px, 0) scale(${scale.toFixed(3)})`;
      if (Math.abs(p.x - r.x) + Math.abs(p.y - r.y) > 0.3 || Math.abs((hot ? 1.9 : 1) - scale) > 0.01) raf = requestAnimationFrame(step);
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(step); };
    const onMove = (e) => {
      if (e.pointerType !== "mouse") return;
      p.x = e.clientX; p.y = e.clientY;
      hot = Boolean(e.target?.closest?.("a, button, [role=button], input, textarea, select"));
      html.dataset.cursorOn = "";
      kick();
    };
    const onLeave = () => { delete html.dataset.cursorOn; };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      delete html.dataset.cursor;
      delete html.dataset.cursorOn;
    };
  }, []);
  return (
    <div aria-hidden="true" className="h-cursor">
      <span ref={ring} className="h-cursor__ring" />
      <span ref={dot} className="h-cursor__dot" />
    </div>
  );
}

/**
 * So dem len khi cuon toi (chi con so; server render san gia tri that -> tat JS / giam chuyen dong thay ngay so
 * dung). Chi dem khi o duoi man hinh luc mo trang (khong nhay so dang nhin thay).
 */
export function CountUp({ value, className }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(value);
  useEffect(() => {
    const el = ref.current;
    const n = Number(value);
    if (!el || !Number.isFinite(n) || n <= 0 || !fxAllowed() || !("IntersectionObserver" in window)) return undefined;
    if (el.getBoundingClientRect().top < window.innerHeight) return undefined;
    setShown(0);
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - t0) / 1100);
        setShown(Math.round(n * (1 - Math.pow(1 - t, 3))));
        if (t < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, { rootMargin: "0px 0px -15% 0px" });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); setShown(value); };
  }, [value]);
  return <span ref={ref} className={className}>{shown}</span>;
}

const TZ = "Asia/Ho_Chi_Minh";
const fmt = new Intl.DateTimeFormat("vi-VN", { timeZone: TZ, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });

/** Gio Viet Nam dang song (ban sac Dong ho cua Sanh) - nhan mono "29/12 · 10:24". */
export function LiveTime({ className, testId }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let t = 0;
    const tick = () => {
      const d = new Date();
      setNow(d);
      t = setTimeout(tick, 60_000 - (d.getSeconds() * 1000 + d.getMilliseconds()) + 50);
    };
    tick();
    return () => clearTimeout(t);
  }, []);
  const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
  return (
    <time suppressHydrationWarning dateTime={now.toISOString()} className={className} data-testid={testId}>
      {parts.day}/{parts.month} · {parts.hour}:{parts.minute}
    </time>
  );
}
