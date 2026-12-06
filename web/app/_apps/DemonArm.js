"use client";

// 1 canh tay quy dai, nhieu khop xuong, chui ra tu mep san khau (tren / duoi / trai / phai / goc) va uon eo nhu ran,
// noi vao ban tay co khop CreepyHand o co tay. Canh tay la duong cong bac 3 (vai -> co tay, tiep tuyen o co tay = huong
// ban tay) + song uon chay doc than (bien do 0 o vai & co tay de khop lien), do day thon dan, 2 u khop xuong.
// Do bong hinh tru bang 6 dai mau long nhau (khong filter -> nhe khi 10 tay cung chay). Moi khung hinh ghi thang
// thuoc tinh d / transform (khong React re-render); vong rAF chi chay khi tay dang hien.
// API (ref): show({ side, anchor, hw, at, theta }) · move({x,y}, { duration, ease, scale, rot }) -> Promise
//            writhe(0..1) · pose / twitch / snap (chuyen cho ban tay) · hide().
import { useEffect, useImperativeHandle, useRef } from "react";
import CreepyHand, { HAND_RATIO, WRIST, WRIST_W } from "./CreepyHand";
import { INWARD, armShape, bandPath, bezierEase, creasePath, linePath } from "@/lib/arm-geometry";

// [mep trong, mep ngoai, mau] - k: -1 phia toi .. +1 phia sang (khop gradient canh tay cua CreepyHand)
const STOPS = [[0x17, 0x12, 0x1c], [0x3a, 0x33, 0x41], [0x6c, 0x65, 0x75], [0x9a, 0x94, 0xa3], [0xc9, 0xc3, 0xcf]];
const mix = (f) => {
  const x = f * (STOPS.length - 1);
  const i = Math.min(STOPS.length - 2, Math.floor(x));
  const u = x - i;
  return `#${STOPS[i].map((c, k) => Math.round(c + (STOPS[i + 1][k] - c) * u).toString(16).padStart(2, "0")).join("")}`;
};
// 10 dai mau long nhau [mep trong, mep ngoai, mau] - k: -1 phia toi .. +1 phia sang; dai cuoi = vet sang ~ +0.25,
// mep phia sang van toi (anh sang hat nguoc) -> khop gradient canh tay cua CreepyHand, chuyen mau min.
export const BANDS = Array.from({ length: 10 }, (_, i) => [i ? -1 + i * 0.12 : -1, i ? 1 - i * 0.058 : 1, mix(i / 9)]);
const NS = 30; // so diem lay mau doc than
export const LIT = -1; // phia sang = +x cua ban tay goc (xem bandPath)
const easeCache = new Map();
const easeOf = (e) => {
  if (typeof e === "function") return e;
  const key = String(e);
  if (!easeCache.has(key)) easeCache.set(key, Array.isArray(e) ? bezierEase(...e) : (t) => t);
  return easeCache.get(key);
};

export default function DemonArm({ ref }) {
  const rig = useRef(null);
  const svg = useRef(null);
  const box = useRef(null);
  const paths = useRef([]);
  const st = useRef(null);
  if (!st.current) {
    st.current = {
      on: false, raf: 0, side: "top", d: [0, 1], A: { x: 0, y: 0 }, hw: 150, theta: 0,
      cur: { x: 0, y: 0, s: 1, r: 0 }, tween: null, amp: 1, ampT: 1,
      ph: [Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28], w1: 2.1 + Math.random() * 0.8, w2: 3.4 + Math.random() * 1.2,
    };
  }

  useImperativeHandle(ref, () => {
    const s = st.current;
    const draw = (now) => {
      const t = now / 1000;
      const { cur, hw, theta } = s;
      const hh = hw * HAND_RATIO;
      const { pts, width } = armShape({ A: s.A, W: cur, d: s.d, r: cur.r, wristW: WRIST_W * hw * cur.s * 1.04, t, amp: s.amp, ph: s.ph, w1: s.w1, w2: s.w2, ns: NS });
      const P = paths.current;
      const base = bandPath(pts, width, LIT, -1, 1);
      P[0]?.setAttribute("d", base); // bong do xuong
      BANDS.forEach(([a, b], k) => P[k + 1]?.setAttribute("d", k === 0 ? base : bandPath(pts, width, LIT, a, b)));
      const n = BANDS.length + 1;
      P[n]?.setAttribute("d", linePath(pts, width, LIT, -0.3, 0.12, 0.96)); // tinh mach
      P[n + 1]?.setAttribute("d", linePath(pts, width, LIT, 0.5, 0.45, 0.98)); // gan co tay
      P[n + 2]?.setAttribute("d", linePath(pts, width, LIT, 0.28, 0.05, 0.9)); // anh sang chay doc
      P[n + 3]?.setAttribute("d", `${creasePath(pts, width, LIT, 0.34)} ${creasePath(pts, width, LIT, 0.64)}`); // nep nhan o khop
      if (box.current) {
        box.current.style.width = `${hw}px`;
        box.current.style.transform = `translate(${cur.x - WRIST.x * hw}px, ${cur.y - WRIST.y * hh}px) rotate(${theta + cur.r}deg) scale(${cur.s})`;
      }
    };
    const step = (now) => {
      const tw = s.tween;
      if (tw) {
        const p = Math.min(1, (now - tw.start) / tw.ms);
        const e = tw.ease(p);
        for (const k of ["x", "y", "s", "r"]) s.cur[k] = tw.from[k] + (tw.to[k] - tw.from[k]) * e;
        if (p >= 1) tw.finish();
      }
      s.amp += (s.ampT - s.amp) * 0.06;
      draw(now);
      s.raf = s.on ? requestAnimationFrame(step) : 0;
    };
    const stopTween = () => { if (s.tween) s.tween.finish(); };
    return {
      show({ side, anchor, hw, at, theta }) {
        stopTween();
        s.side = side;
        s.d = INWARD[side];
        s.A = { ...anchor };
        s.hw = hw;
        s.theta = theta;
        s.cur = { x: at.x, y: at.y, s: 1, r: 0 };
        s.amp = 1;
        s.ampT = 1;
        s.on = true;
        if (svg.current) svg.current.style.display = "";
        if (box.current) box.current.style.display = "";
        draw(performance.now());
        if (!s.raf) s.raf = requestAnimationFrame(step);
      },
      move(to, { duration = 0.5, ease = [0.22, 1, 0.36, 1], scale, rot } = {}) {
        stopTween();
        const target = { x: to.x, y: to.y, s: scale ?? s.cur.s, r: rot ?? s.cur.r };
        return new Promise((resolve) => {
          const tw = {
            from: { ...s.cur }, to: target, ms: Math.max(1, duration * 1000), ease: easeOf(ease), start: performance.now(),
            finish: () => {
              if (s.tween !== tw) return;
              s.tween = null;
              clearTimeout(tw.guard);
              s.cur = { ...target };
              resolve();
            },
          };
          tw.guard = setTimeout(tw.finish, duration * 1000 + 160); // tab an (rAF dung) van khong treo
          s.tween = tw;
          if (s.on && !s.raf) s.raf = requestAnimationFrame(step);
        });
      },
      writhe(v) { s.ampT = v; },
      pose: (...a) => rig.current?.pose(...a) ?? Promise.resolve(),
      twitch: (on) => rig.current?.twitch(on),
      snap: (name) => rig.current?.snap(name),
      hide() {
        stopTween();
        s.on = false;
        if (s.raf) cancelAnimationFrame(s.raf);
        s.raf = 0;
        rig.current?.twitch(false);
        if (svg.current) svg.current.style.display = "none";
        if (box.current) box.current.style.display = "none";
      },
    };
  }, []);

  useEffect(() => {
    const s = st.current;
    return () => { s.on = false; if (s.raf) cancelAnimationFrame(s.raf); s.raf = 0; if (s.tween) s.tween.finish(); };
  }, []);

  const setPath = (k) => (el) => { paths.current[k] = el; };
  const n = BANDS.length + 1;
  return (
    <>
      <svg ref={svg} aria-hidden="true" focusable="false" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" style={{ display: "none" }}>
        <path ref={setPath(0)} fill="rgba(0,0,0,0.42)" transform="translate(9 14)" />
        {BANDS.map(([, , c], k) => <path key={k} ref={setPath(k + 1)} fill={c} stroke={k === 0 ? "rgba(8,3,12,0.8)" : "none"} strokeWidth="1" />)}
        <path ref={setPath(n)} fill="none" stroke="rgba(70,48,100,0.6)" strokeWidth="1.6" strokeLinecap="round" />
        <path ref={setPath(n + 1)} fill="none" stroke="rgba(30,22,38,0.45)" strokeWidth="1.1" strokeLinecap="round" />
        <path ref={setPath(n + 2)} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="1.2" strokeLinecap="round" />
        <path ref={setPath(n + 3)} fill="none" stroke="rgba(14,8,20,0.55)" strokeWidth="1" strokeLinecap="round" />
      </svg>
      <div
        ref={box}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 will-change-transform"
        style={{ display: "none", transformOrigin: `${WRIST.x * 100}% ${WRIST.y * 100}%` }}
      >
        <CreepyHand ref={rig} initial="claw" forearm={false} shadow="flat" />
      </div>
    </>
  );
}
