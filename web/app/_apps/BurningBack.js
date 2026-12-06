"use client";

// Lua dot phan mat sau con lai sau khi canh tay quy giat rach la bai (mo phong o lib/burn-render, ve Canvas 2D).
// 1 canvas / la, chi ton tai trong luc chay (~3–4 s) roi tu go. Khong filter, khong WebGL; moi khung chi duyet
// "cua so dang chay" cua luoi giay + day len GPU dung vung vua doi.
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { CARD_BACK } from "@/lib/tarot";
import { createBurn } from "@/lib/burn-render";
import { warmBurnField } from "@/lib/burn-field";

let backImg = null;
/** Tai truoc anh mat sau (dung de ve phan giay con lai) + lam nong truong chay luc ranh. Goi khi mo san khau. */
export function preloadBurn() {
  if (typeof window === "undefined") return;
  if (!backImg) {
    backImg = new Image();
    backImg.decoding = "async";
    backImg.src = CARD_BACK;
  }
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 200));
  idle(() => { try { warmBurnField(); } catch { /* bo qua */ } }, { timeout: 1500 });
}
/** Anh mat sau da san sang de ve len canvas chua (chua -> la bai dung kieu xe cu, khong chay). */
export const burnReady = () => Boolean(backImg?.complete && backImg.naturalWidth > 0);

const makeCanvas = (w, h) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
};

/** claw: { axis, marks } cua la; quality 0..1 (nhieu la cung chay -> it hat hon); onEnd khi lua tat han. */
const BurningBack = memo(function BurningBack({ claw, seed, quality = 1, onEnd }) {
  const ref = useRef(null);
  const [box, setBox] = useState(null);
  const endRef = useRef(onEnd);
  useEffect(() => { endRef.current = onEnd; }, [onEnd]);

  // Do kich thuoc bo cuc cua la (offset* khong bi anh huong boi transform dang keo giat)
  useLayoutEffect(() => {
    const card = ref.current?.parentElement;
    if (!card) return;
    const w = Math.round(card.offsetWidth);
    const h = Math.round(card.offsetHeight);
    if (w < 8 || h < 8) { endRef.current?.(); return; }
    setBox({ w, h, pad: { l: Math.round(w * 0.42), r: Math.round(w * 0.42), t: Math.round(w * 1.05), b: Math.round(w * 0.4) } });
  }, []);

  useLayoutEffect(() => {
    const canvas = ref.current?.firstChild;
    if (!box || !canvas || !burnReady()) return undefined;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const burn = createBurn({ w: box.w, h: box.h, claw, seed, back: backImg, makeCanvas, pad: box.pad, quality });
    canvas.width = Math.round(burn.cw * dpr);
    canvas.height = Math.round(burn.ch * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    burn.step(0);
    burn.draw(ctx); // khung dau ve ngay truoc khi trinh duyet ve -> khong loe mat bai
    let raf = 0;
    let last = performance.now();
    const frame = (t) => {
      const dt = (t - last) / 1000;
      last = t;
      burn.step(dt);
      burn.draw(ctx);
      if (burn.done) { endRef.current?.(); return; }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [box, claw, seed, quality]);

  // Anh chua tai (hiem) -> bao xong ngay de la dung kieu xe cu
  useEffect(() => { if (box && !burnReady()) endRef.current?.(); }, [box]);

  return (
    <span ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 z-[5]">
      <canvas
        className="absolute"
        style={box ? { left: -box.pad.l, top: -box.pad.t, width: box.w + box.pad.l + box.pad.r, height: box.h + box.pad.t + box.pad.b } : { display: "none" }}
      />
    </span>
  );
});

export default BurningBack;
