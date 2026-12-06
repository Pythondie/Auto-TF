"use client";

// 1 canh tay quy dai, nhieu khop xuong, chui ra tu mep san khau (tren / duoi / trai / phai / goc) va uon eo nhu ran,
// noi vao ban tay co khop CreepyHand o co tay. Canh tay la duong cong bac 3 (vai -> co tay, tiep tuyen o co tay = huong
// ban tay) + song uon chay doc than (bien do 0 o vai & co tay de khop lien), do day thon dan, 2 u khop xuong.
// Do bong hinh tru bang 10 dai mau long nhau (khong filter -> nhe khi 10 tay cung chay). Moi khung hinh ghi thang
// thuoc tinh d / transform (khong React re-render); vong rAF chi chay khi tay dang hien.
// Muot (120 Hz): tween chi day "dich"; co tay that duoi theo dich qua bo loc bac 2 (follower) -> van toc lien tuc giua
// cac pha, tich phan theo dt that. KHONG scale bang JS (lop will-change bi raster co dinh -> phong to la vo hat) va khong
// filter tren ban tay dang chuyen dong.
// API (ref): show({ side, anchor, hw, at, theta, dir }) · move({x,y}, { duration, ease, rot, f, z, r }) -> Promise
//            writhe(0..1) · pose / twitch / snap (chuyen cho ban tay) · hide().
import { memo, useEffect, useImperativeHandle, useRef } from "react";
import CreepyHand, { HAND_RATIO, WRIST, WRIST_W } from "./CreepyHand";
import { INWARD, armShape, bandPath, bezierEase, creasePath, follower, linePath } from "@/lib/arm-geometry";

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

const FOLLOW = { f: 3.4, z: 0.82, r: 1.1 }; // mac dinh: bat kip ~50ms, vuot rat nhe -> co quan tinh nhu tay that

function DemonArm({ ref }) {
  const rig = useRef(null);
  const svg = useRef(null);
  const box = useRef(null);
  const paths = useRef([]);
  const st = useRef(null);
  if (!st.current) {
    st.current = {
      on: false, raf: 0, last: 0, d: [0, 1], A: { x: 0, y: 0 }, hw: 150, theta: 0,
      goal: { x: 0, y: 0, r: 0 }, tween: null, amp: 1, ampT: 1,
      fx: follower(FOLLOW), fy: follower(FOLLOW), fr: follower(FOLLOW),
      ph: [Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28], w1: 2.1 + Math.random() * 0.8, w2: 3.4 + Math.random() * 1.2,
    };
  }

  useImperativeHandle(ref, () => {
    const s = st.current;
    const draw = (now) => {
      const { hw, theta } = s;
      const hh = hw * HAND_RATIO;
      const W = { x: s.fx.y, y: s.fy.y };
      const rot = s.fr.y;
      const { pts, width } = armShape({ A: s.A, W, d: s.d, r: rot, wristW: WRIST_W * hw * 1.04, t: now / 1000, amp: s.amp, ph: s.ph, w1: s.w1, w2: s.w2, ns: NS });
      const P = paths.current;
      const base = bandPath(pts, width, LIT, -1, 1);
      P[0]?.setAttribute("d", base); // bong do xuong
      BANDS.forEach(([a, b], k) => P[k + 1]?.setAttribute("d", k === 0 ? base : bandPath(pts, width, LIT, a, b)));
      const n = BANDS.length + 1;
      P[n]?.setAttribute("d", linePath(pts, width, LIT, -0.3, 0.12, 0.96)); // tinh mach
      P[n + 1]?.setAttribute("d", linePath(pts, width, LIT, 0.5, 0.45, 0.98)); // gan co tay
      P[n + 2]?.setAttribute("d", linePath(pts, width, LIT, 0.28, 0.05, 0.9)); // anh sang chay doc
      P[n + 3]?.setAttribute("d", `${creasePath(pts, width, LIT, 0.34)} ${creasePath(pts, width, LIT, 0.64)}`); // nep nhan o khop
      if (box.current) box.current.style.transform = `translate3d(${(W.x - WRIST.x * hw).toFixed(2)}px, ${(W.y - WRIST.y * hh).toFixed(2)}px, 0) rotate(${(theta + rot).toFixed(2)}deg)`;
    };
    const step = (now) => {
      const dt = s.last ? Math.min(0.1, (now - s.last) / 1000) : 1 / 120;
      s.last = now;
      const tw = s.tween;
      if (tw) {
        const p = Math.max(0, Math.min(1, (now - tw.start) / tw.ms));
        const e = tw.ease(p);
        for (const k of ["x", "y", "r"]) s.goal[k] = tw.from[k] + (tw.to[k] - tw.from[k]) * e;
        if (p >= 1) tw.finish();
      }
      s.fx.step(s.goal.x, dt);
      s.fy.step(s.goal.y, dt);
      s.fr.step(s.goal.r, dt);
      s.amp += (s.ampT - s.amp) * (1 - Math.exp(-dt * 3.5));
      draw(now);
      s.raf = s.on ? requestAnimationFrame(step) : 0;
      if (!s.on) s.last = 0;
    };
    // ngat tween dang chay: dich dung tai cho (khong nhay toi dich cu) -> doan moi noi tiep lien mach
    const stopTween = () => { if (s.tween) s.tween.cancel(); };
    const tune = (p) => { s.fx.tune(p); s.fy.tune(p); s.fr.tune(p); };
    return {
      show({ side, anchor, hw, at, theta, dir }) {
        stopTween();
        s.d = dir || INWARD[side];
        s.A = { ...anchor };
        s.hw = hw;
        s.theta = theta;
        s.goal = { x: at.x, y: at.y, r: 0 };
        s.fx.reset(at.x);
        s.fy.reset(at.y);
        s.fr.reset(0);
        tune(FOLLOW);
        s.amp = 1;
        s.ampT = 1;
        s.on = true;
        s.last = 0;
        if (box.current) box.current.style.width = `${hw}px`;
        draw(performance.now());
        if (svg.current) svg.current.style.display = "";
        if (box.current) box.current.style.display = "";
        if (!s.raf) s.raf = requestAnimationFrame(step);
      },
      // Tween dich (x, y, goc). f / z / r: chinh do "bam" cua co tay that theo dich cho rieng doan nay.
      move(to, { duration = 0.5, ease = [0.22, 1, 0.36, 1], rot, f, z, r } = {}) {
        stopTween();
        tune({ ...FOLLOW, ...(f ? { f } : {}), ...(z ? { z } : {}), ...(r != null ? { r } : {}) });
        const target = { x: to.x, y: to.y, r: rot ?? s.goal.r };
        return new Promise((resolve) => {
          const tw = {
            from: { ...s.goal }, to: target, ms: Math.max(1, duration * 1000), ease: easeOf(ease), start: performance.now(),
            finish: () => {
              if (s.tween !== tw) return;
              s.tween = null;
              clearTimeout(tw.guard);
              s.goal = { ...target };
              resolve();
            },
            cancel: () => {
              if (s.tween !== tw) return;
              s.tween = null;
              clearTimeout(tw.guard);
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
        s.last = 0;
        rig.current?.twitch(false);
        if (svg.current) svg.current.style.display = "none";
        if (box.current) box.current.style.display = "none";
      },
    };
  }, []);

  useEffect(() => {
    const s = st.current;
    return () => { s.on = false; if (s.raf) cancelAnimationFrame(s.raf); s.raf = 0; if (s.tween) s.tween.cancel(); };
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
        <CreepyHand ref={rig} initial="claw" forearm={false} shadow="none" />
      </div>
    </>
  );
}

// memo: setState cua san khau (vet cao, lat la, hang doi) khong render lai canh tay giua luc dang chay
export default memo(DemonArm);
