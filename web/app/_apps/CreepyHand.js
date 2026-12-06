"use client";

// Ban tay quy co khop (SVG): 4 ngon x 3 dot + ngon cai 2 dot + co tay, moi khop la 1 lo xo (co quan tinh, vuot nhe)
// -> co / duoi / nhon / nam / hat tung nhu tay that. Co giat ron ron khi lo lung (twitch).
// Khong React re-render khi chuyen dong: 1 vong requestAnimationFrame ghi thang thuoc tinh transform; tu dung khi dung yen.
// API (ref): pose(ten, { speed, maxMs }) -> Promise (xong khi gan toi tu the) · twitch(bool) · snap(ten).
import { useEffect, useId, useImperativeHandle, useRef } from "react";

// Khung ve (don vi SVG). Goc (0,0) = co tay, ngon chi xuong (+y). Goc quay duong = co ve phia long ban tay (ben trai).
const VB = { x: -100, y: -340, w: 190, h: 580 };
export const HAND_RATIO = VB.h / VB.w;
/** Diem co tay (goc khung ve) theo ti le khung ban tay - noi canh tay ngoai (ArmSwarm) noi vao. */
export const WRIST = { x: -VB.x / VB.w, y: -VB.y / VB.h };
/** Be ngang co tay theo ti le be ngang khung ban tay. */
export const WRIST_W = 35.2 / VB.w;

// [goc xoe co dinh, x, y, do dai 3 dot, be rong goc, mong]
const FINGERS = {
  p: { fan: 17, x: 17, y: 62, lens: [32, 22, 16], w: 8.5, claw: 17 },
  r: { fan: 9, x: 8, y: 67, lens: [40, 27, 19], w: 9.5, claw: 20 },
  m: { fan: 2, x: -2, y: 69, lens: [44, 29, 20], w: 10, claw: 21 },
  i: { fan: -4, x: -13, y: 66, lens: [38, 26, 18], w: 10, claw: 15 },
};
const THUMB = { fan: 0, x: -18, y: 34, lens: [36, 26], w: 11, claw: 15 };
const HOOK = 18; // mong cong ve phia long ban tay

// Tu the: w = co tay, i/m/r/p = 3 khop moi ngon, t = 2 khop ngon cai (do)
const POSES = {
  relaxed: { w: 0, i: [12, 18, 12], m: [16, 20, 14], r: [22, 24, 14], p: [28, 26, 16], t: [38, 12] },
  open: { w: -10, i: [-15, -8, -4], m: [-10, -5, -2], r: [-5, -2, 0], p: [2, 0, 2], t: [70, -15] },
  claw: { w: -6, i: [25, 40, 30], m: [30, 45, 35], r: [35, 50, 35], p: [40, 50, 35], t: [55, 20] },
  // cao: dot cuoi gap sau, mong cam xuong mat la; ngon xoe deu de 4 vet cao cach nhau
  rake: { w: 0, i: [16, 26, 22], m: [3, 22, 20], r: [-9, 20, 18], p: [-20, 18, 16], t: [64, 26] },
  fist: { w: -12, i: [62, 88, 55], m: [62, 90, 55], r: [64, 90, 55], p: [66, 90, 55], t: [-8, 30] },
  throw: { w: 16, i: [-28, -14, -6], m: [-22, -10, -4], r: [-16, -8, -2], p: [-8, -4, 0], t: [82, -22] },
};
const vec = (p) => [p.w, ...p.i, ...p.m, ...p.r, ...p.p, ...p.t];
const N = 15; // so khop
const FAN = [0, FINGERS.i.fan, 0, 0, FINGERS.m.fan, 0, 0, FINGERS.r.fan, 0, 0, FINGERS.p.fan, 0, 0, THUMB.fan, 0];
const SLOT = { i: 1, m: 4, r: 7, p: 10, t: 13 };

// ---- dong hoc thuan: diem dau mong trong tu the -> dat ban tay sao cho diem nhon trung mep la bai
const rad = (d) => (d * Math.PI) / 180;
function tipOf(f, angles, wrist) {
  let { x, y } = f;
  let acc = f.fan;
  angles.forEach((a, k) => { acc += a; x -= f.lens[k] * Math.sin(rad(acc)); y += f.lens[k] * Math.cos(rad(acc)); });
  acc += HOOK;
  x -= f.claw * Math.sin(rad(acc));
  y += f.claw * Math.cos(rad(acc));
  const c = Math.cos(rad(wrist));
  const s = Math.sin(rad(wrist));
  return { x: x * c - y * s, y: x * s + y * c };
}
const frac = (pt) => ({ x: (pt.x - VB.x) / VB.w, y: (pt.y - VB.y) / VB.h });
const R = POSES.rake;
/** Dau 4 mong (tu the rake) theo ti le khung ban tay -> vi tri 4 vet cao tren la bai. */
export const RAKE_TIPS = ["i", "m", "r", "p"].map((k) => frac(tipOf(FINGERS[k], R[k], R.w)));
/** Diem giua 4 mong khi cao. */
export const RAKE = { x: RAKE_TIPS.reduce((n, t) => n + t.x, 0) / 4, y: RAKE_TIPS.reduce((n, t) => n + t.y, 0) / 4 };
/** Diem long nam tay (tu the fist) - noi dong xu roi ra. */
const F = POSES.fist;
const fistTips = [tipOf(FINGERS.i, F.i, F.w), tipOf(FINGERS.m, F.m, F.w), tipOf(FINGERS.r, F.r, F.w), tipOf(THUMB, F.t, F.w)];
export const FIST = frac({ x: fistTips.reduce((n, t) => n + t.x, 0) / 4, y: fistTips.reduce((n, t) => n + t.y, 0) / 4 + 6 });

// ---- ve
function Phalanx({ len, w0, w1, skin, last, claw, clawFill }) {
  // dot xuong gay: phinh o khop, thot giua; khop xuong u len; nep nhan; mong dai cong
  const m = Math.min(w0, w1) * 0.36;
  const body = `M${-w0 / 2} 0 C${-m} ${len * 0.35} ${-m} ${len * 0.62} ${-w1 / 2} ${len} L${w1 / 2} ${len} C${m * 1.1} ${len * 0.62} ${m * 1.1} ${len * 0.35} ${w0 / 2} 0 Z`;
  return (
    <>
      <path d={body} fill={skin} stroke="rgba(10,4,16,0.7)" strokeWidth="0.7" strokeLinejoin="round" />
      <path d={`M${m * 0.7} ${len * 0.18} C${m * 0.9} ${len * 0.45} ${m * 0.9} ${len * 0.6} ${w1 * 0.28} ${len * 0.88}`} stroke="rgba(255,255,255,0.16)" strokeWidth="0.8" fill="none" strokeLinecap="round" />
      <path d={`M${-w0 * 0.34} ${len * 0.13} q${w0 * 0.3} 1.8 ${w0 * 0.62} -0.4 M${-w0 * 0.3} ${len * 0.2} q${w0 * 0.28} 1.4 ${w0 * 0.56} -0.3`} stroke="rgba(20,10,30,0.55)" strokeWidth="0.55" fill="none" />
      <ellipse cx={w0 * 0.08} cy="0" rx={w0 / 2 + 1.1} ry={w0 / 2 + 0.4} fill={skin} />
      <ellipse cx={w0 * 0.22} cy="-0.6" rx={w0 * 0.2} ry={w0 * 0.16} fill="rgba(255,255,255,0.14)" />
      {last && (
        <path
          d={`M${-w1 / 2 - 0.4} ${len - 3} C${-w1 / 2 - 2} ${len + claw * 0.4} ${-w1 * 0.4 - 3} ${len + claw * 0.8} ${-w1 * 0.6 - 6} ${len + claw} C${-w1 * 0.1} ${len + claw * 0.7} ${w1 / 2 + 0.8} ${len + claw * 0.3} ${w1 / 2 + 0.4} ${len - 3} Z`}
          fill={clawFill}
          stroke="rgba(0,0,0,0.7)"
          strokeWidth="0.5"
        />
      )}
    </>
  );
}

function Finger({ f, slot, joints, skin, clawFill, init, segs = 3 }) {
  const widths = [f.w, f.w * 0.86, f.w * 0.74, f.w * 0.62];
  const build = (k) => {
    if (k >= segs) return null;
    return (
      <g ref={(el) => { joints.current[slot + k] = el; }} transform={`rotate(${init[slot + k] + FAN[slot + k]})`}>
        <Phalanx len={f.lens[k]} w0={widths[k]} w1={widths[k + 1]} skin={skin} last={k === segs - 1} claw={f.claw} clawFill={clawFill} />
        <g transform={`translate(0 ${f.lens[k]})`}>{build(k + 1)}</g>
      </g>
    );
  };
  return <g transform={`translate(${f.x} ${f.y})`}>{build(0)}</g>;
}

/**
 * Ban tay quy. Dat trong 1 the boc co chieu rong xac dinh (SVG gian theo chieu rong, cao = rong x HAND_RATIO).
 * glow: "violet" | "amber".
 */
export default function CreepyHand({ ref, glow = "violet", initial = "relaxed", className = "", forearm = true, shadow = "glow" }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const id = (n) => `${n}-${uid}`;
  const joints = useRef([]);
  const init = vec(POSES[initial] || POSES.relaxed);
  const sim = useRef({ x: init.slice(), v: new Array(N).fill(0), target: init.slice(), k: 170, twitch: false, amp: 0, raf: 0, last: 0, t: 0, nextJerk: 0, waiters: [] });

  useImperativeHandle(ref, () => {
    const s = sim.current;
    const write = () => {
      const now = s.t;
      for (let j = 0; j < N; j += 1) {
        const el = joints.current[j];
        if (!el) continue;
        // co giat: 2 song sin lech pha + xung giat ngau nhien (them vao van toc)
        const n = s.amp > 0.001 && j > 0 ? s.amp * 3.2 * Math.sin(now * (5.3 + j * 0.7) + j * 1.9) + s.amp * 1.8 * Math.sin(now * (11.7 + j * 1.3) + j) : 0;
        el.setAttribute("transform", `rotate(${(s.x[j] + FAN[j] + n).toFixed(2)})`);
      }
    };
    const settle = () => {
      let err = 0;
      for (let j = 0; j < N; j += 1) err = Math.max(err, Math.abs(s.target[j] - s.x[j]));
      return err;
    };
    const step = (ts) => {
      const dt = Math.min(0.034, s.last ? (ts - s.last) / 1000 : 0.016);
      s.last = ts;
      s.t += dt;
      const c = 2 * 0.62 * Math.sqrt(s.k); // giam chan hoi thieu -> vuot nhe roi lang
      s.amp += ((s.twitch ? 1 : 0) - s.amp) * Math.min(1, dt * 6); // bien do co giat tang / giam muot
      for (let j = 0; j < N; j += 1) {
        s.v[j] += ((s.target[j] - s.x[j]) * s.k - s.v[j] * c) * dt;
        s.x[j] += s.v[j] * dt;
      }
      if (s.twitch && s.t > s.nextJerk) {
        const j = 1 + Math.floor(Math.random() * (N - 1));
        s.v[j] += (Math.random() < 0.5 ? -1 : 1) * (140 + Math.random() * 160);
        s.nextJerk = s.t + 0.35 + Math.random() * 1.1;
      }
      write();
      const err = settle();
      const speed = s.v.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      s.waiters = s.waiters.filter((w) => (err < w.tol ? (w.done(), false) : true));
      if (s.twitch || s.amp > 0.01 || err > 0.3 || speed > 1) s.raf = requestAnimationFrame(step);
      else { s.raf = 0; s.last = 0; }
    };
    const kick = () => { if (!s.raf) s.raf = requestAnimationFrame(step); };
    return {
      pose(name, { speed = 1, maxMs = 700, tol = 4 } = {}) {
        const p = POSES[name];
        if (!p) return Promise.resolve();
        s.target = vec(p);
        s.k = 170 * speed * speed;
        kick();
        return new Promise((resolve) => {
          let finished = false;
          const done = () => { if (!finished) { finished = true; resolve(); } };
          s.waiters.push({ tol, done });
          setTimeout(done, maxMs); // tab an (rAF dung) van khong treo
        });
      },
      twitch(on) { s.twitch = !!on; if (on) kick(); },
      snap(name) {
        const p = POSES[name];
        if (!p) return;
        s.target = vec(p);
        s.x = vec(p);
        s.v.fill(0);
        write();
      },
    };
  }, []);

  useEffect(() => {
    const s = sim.current;
    return () => { if (s.raf) cancelAnimationFrame(s.raf); s.raf = 0; s.waiters.forEach((w) => w.done()); s.waiters = []; };
  }, []);

  const clawFill = `url(#${id("claw")})`;
  const tone = glow === "amber" ? "rgba(251,191,36,0.45)" : "rgba(167,139,250,0.5)";
  return (
    <svg
      viewBox={`${VB.x} ${VB.y} ${VB.w} ${VB.h}`}
      className={`block h-auto w-full overflow-visible ${className}`}
      style={{ filter: shadow === "glow" ? `drop-shadow(0 0 10px ${tone}) drop-shadow(0 12px 18px rgba(0,0,0,0.7))` : "drop-shadow(0 7px 6px rgba(0,0,0,0.6))" }}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={id("skin")} gradientUnits="userSpaceOnUse" x1="-6" y1="0" x2="6" y2="0">
          <stop offset="0" stopColor="#241e2b" />
          <stop offset="0.3" stopColor="#8e8797" />
          <stop offset="0.6" stopColor="#d4cfd8" />
          <stop offset="1" stopColor="#2a2331" />
        </linearGradient>
        <linearGradient id={id("skinFar")} gradientUnits="userSpaceOnUse" x1="-6" y1="0" x2="6" y2="0">
          <stop offset="0" stopColor="#15111a" />
          <stop offset="0.4" stopColor="#5f5868" />
          <stop offset="0.65" stopColor="#8d8696" />
          <stop offset="1" stopColor="#18131d" />
        </linearGradient>
        <linearGradient id={id("claw")} gradientUnits="userSpaceOnUse" x1="-5" y1="0" x2="5" y2="0">
          <stop offset="0" stopColor="#050307" />
          <stop offset="0.55" stopColor="#4a3f52" />
          <stop offset="1" stopColor="#0b080d" />
        </linearGradient>
        <linearGradient id={id("arm")} gradientUnits="userSpaceOnUse" x1="-28" y1="0" x2="28" y2="0">
          <stop offset="0" stopColor="#1d1823" />
          <stop offset="0.35" stopColor="#7d7686" />
          <stop offset="0.62" stopColor="#c7c1cc" />
          <stop offset="1" stopColor="#241e2a" />
        </linearGradient>
        <linearGradient id={id("fadeG")} gradientUnits="userSpaceOnUse" x1="0" y1="-340" x2="0" y2="-150">
          <stop offset="0" stopColor="#000" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
        <mask id={id("fade")} maskUnits="userSpaceOnUse" x={VB.x} y={VB.y} width={VB.w} height={VB.h}>
          <rect x={VB.x} y={VB.y} width={VB.w} height={VB.h} fill={`url(#${id("fadeG")})`} />
        </mask>
      </defs>

      {/* Canh tay gay guoc, mo dan vao bong toi (ArmSwarm tu ve canh tay uon eo -> forearm=false) */}
      <g mask={`url(#${id("fade")})`} display={forearm ? undefined : "none"}>
        <path d="M-17 4 C-21 -40 -17 -90 -22 -150 C-25 -200 -20 -260 -24 -340 L24 -340 C21 -270 25 -210 21 -150 C18 -95 22 -45 17 4 Z" fill={`url(#${id("arm")})`} stroke="rgba(18,8,28,0.55)" strokeWidth="1" />
        <path d="M-6 -300 C-10 -220 -2 -160 -8 -90 C-11 -50 -4 -20 -7 0 M8 -260 C4 -190 12 -120 6 -40" stroke="rgba(76,55,110,0.55)" strokeWidth="1.4" fill="none" strokeLinecap="round" />
        <path d="M-14 -200 C-16 -150 -12 -100 -15 -60" stroke="rgba(255,255,255,0.18)" strokeWidth="1" fill="none" />
        <ellipse cx="14" cy="-6" rx="5" ry="4" fill={`url(#${id("arm")})`} opacity="0.9" />
      </g>

      {/* Ban tay (quay quanh co tay) */}
      <g ref={(el) => { joints.current[0] = el; }} transform={`rotate(${init[0]})`}>
        <Finger f={FINGERS.p} slot={SLOT.p} joints={joints} init={init} clawFill={clawFill} skin={`url(#${id("skinFar")})`} />
        <Finger f={FINGERS.r} slot={SLOT.r} joints={joints} init={init} clawFill={clawFill} skin={`url(#${id("skinFar")})`} />
        <path d="M-17 -2 C-27 18 -31 46 -24 71 C-14 76 -4 74 4 76 C12 72 18 70 24 64 C27 40 23 18 17 -2 Z" fill={`url(#${id("arm")})`} stroke="rgba(18,8,28,0.6)" strokeWidth="0.9" />
        <path d="M2 4 C-2 24 -6 40 -11 60 M7 4 C5 26 2 44 0 63 M12 4 C12 26 10 44 9 61 M15 6 C17 26 17 42 18 56" stroke="rgba(255,255,255,0.16)" strokeWidth="1.3" fill="none" strokeLinecap="round" />
        <path d="M3 5 C-1 25 -5 41 -10 60 M8 5 C6 27 3 45 1 63 M13 5 C13 27 11 45 10 61" stroke="rgba(10,4,16,0.35)" strokeWidth="0.6" fill="none" transform="translate(1.2 0)" />
        <path d="M-4 10 C-8 30 -3 44 -9 58" stroke="rgba(76,55,110,0.5)" strokeWidth="1.1" fill="none" />
        {/* che duong noi co tay */}
        <path d="M-17.6 -8 L17.6 -8 L17.2 6 C8 9 -8 9 -17.2 6 Z" fill={`url(#${id("arm")})`} />
        <Finger f={FINGERS.m} slot={SLOT.m} joints={joints} init={init} clawFill={clawFill} skin={`url(#${id("skin")})`} />
        <Finger f={FINGERS.i} slot={SLOT.i} joints={joints} init={init} clawFill={clawFill} skin={`url(#${id("skin")})`} />
        <ellipse cx="-18" cy="28" rx="8.5" ry="15" fill={`url(#${id("arm")})`} />
        <path d="M-25 20 C-27 30 -26 38 -22 44" stroke="rgba(10,4,16,0.45)" strokeWidth="0.7" fill="none" />
        <Finger f={THUMB} slot={SLOT.t} joints={joints} init={init} clawFill={clawFill} skin={`url(#${id("skin")})`} segs={2} />
      </g>
    </svg>
  );
}
