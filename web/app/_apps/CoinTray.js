"use client";

// Mam xu 3D: 3 dong xu la vat ran mo phong (lib/coin-physics), ve bang CSS 3D (matrix3d) tren mat phang mam nghieng.
// Mo phong chay 1 lan luc tung (~5 ms) -> phat lai theo thoi gian thuc trong 1 vong rAF, ghi thang transform vao DOM
// (khong qua React). Bong do anh sang tren dinh: hinh chieu vuong goc cua dia xu xuong mat mam (dung ma tran quay),
// mo dan khi xu bay cao. Mat xu sang / toi theo goc toi anh sang (Lambert) khi lon nhao.
import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useRef } from "react";
import { COIN, FLIP, TRAY, qaxis, qmat, qmul, sampleAt, tossCoins } from "@/lib/coin-physics";
import { playImpacts } from "../_lib/impactAudio";

export const TRAY_W = 260;
export const TRAY_H = 170;
const OX = TRAY_W / 2; // goc toa do the gioi (tam mam) tren man hinh, trong hop mam
const OY = 98;
const TILT = (56 * Math.PI) / 180;
const PERSP = 640;
const COS = Math.cos(TILT);
const SIN = Math.sin(TILT);
const IDLE = [[-64, -4], [0, 10], [64, -4]];
// Huong anh sang (the gioi): tren cao, lech trai, hoi ve phia nguoi xem
const L = (() => { const v = [-0.35, 0.45, 0.82]; const l = Math.hypot(...v); return v.map((x) => x / l); })();

/** Chieu diem the gioi -> toa do trong hop mam (khop phep bien doi CSS ben duoi). */
export function project(x, y, z) {
  const Y = y * COS - z * SIN;
  const Z = y * SIN + z * COS;
  const k = PERSP / (PERSP - Z);
  return { x: OX + x * k, y: OY + Y * k };
}
/** Do cao the gioi z cua diem tren truc giua (x = 0, y = 0) hien o toa do man hinh sy (trong hop mam). */
export function heightAt(sy) {
  const ys = sy - OY;
  return Math.max(30, (ys * PERSP) / (ys * COS - PERSP * SIN));
}

/** Dong xu co lo vuong: yang = mat chu (ngua). */
export function CoinFace({ yang, back = false, shadeRef }) {
  return (
    <span
      style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden", transform: `${back ? "rotateY(180deg) " : ""}translateZ(${COIN.h / 2}px)` }}
      className={`absolute inset-0 grid place-items-center overflow-hidden rounded-full ring-1 ${yang ? "bg-[radial-gradient(circle_at_35%_30%,#fde68a,#d4a017_45%,#7c5a10_100%)] ring-amber-200/70" : "bg-[radial-gradient(circle_at_35%_30%,#a8a29e,#57534e_50%,#1c1917_100%)] ring-stone-300/40"}`}
    >
      <span className="absolute inset-[5px] rounded-full border border-black/25" />
      {yang ? (
        <span className="absolute inset-0 font-serif text-[9px] font-bold leading-none text-amber-950/80">
          <span className="absolute left-1/2 top-[6px] -translate-x-1/2">通</span>
          <span className="absolute bottom-[6px] left-1/2 -translate-x-1/2">寶</span>
          <span className="absolute left-[7px] top-1/2 -translate-y-1/2">乾</span>
          <span className="absolute right-[7px] top-1/2 -translate-y-1/2">隆</span>
        </span>
      ) : (
        <span className="absolute inset-[11px] rounded-full border border-dashed border-stone-200/25" />
      )}
      <span className="relative size-3 rounded-[2px] bg-black/85 ring-1 ring-black/40" />
      <span ref={shadeRef} className="absolute inset-0 rounded-full bg-black opacity-0" />
    </span>
  );
}

const css3d = (p, m) =>
  `matrix3d(${m[0]},${m[3]},${m[6]},0,${m[1]},${m[4]},${m[7]},0,${m[2]},${m[5]},${m[8]},0,${p[0]},${p[1]},${p[2]},1)`;

/**
 * ref API:
 *  prepare(values, seed, releaseY) -> mo phong (tinh truoc trong luc tay dang lac)
 *  play(sim, { sound }) -> Promise (xu nam yen) · gather() -> Promise (truot ve giua, chui vao nam tay)
 *  restPoint() -> diem giua cac xu tren man hinh (trong hop mam) · show(values) 3 xu nam yen o cho cu (khong dong)
 */
const IDLE_V = [3, 2, 3];

const CoinTray = memo(forwardRef(function CoinTray(_props, ref) {
  const coinEls = useRef([]);
  const shadowEls = useRef([]);
  const shadeEls = useRef([]); // [coin][0 = mat chu, 1 = mat sap]
  const state = useRef({ poses: [], raf: 0, stop: null });

  // ve 1 xu tai (p, q); opacity tuy chon
  const draw = useCallback((i, p, q, alpha = 1) => {
    const el = coinEls.current[i];
    const sh = shadowEls.current[i];
    if (!el) return;
    const m = qmat(q);
    el.style.transform = css3d(p, m);
    el.style.opacity = alpha;
    if (sh) {
      // hinh chieu dia xu xuong mat mam: 2 cot dau cua R (bo thanh phan z); cao -> loang rong + mo
      const k = 1 + Math.max(0, p[2] - 2) / 140;
      sh.style.transform = `matrix(${m[0] * k},${m[3] * k},${m[1] * k},${m[4] * k},${p[0]},${p[1]})`;
      sh.style.opacity = alpha * 0.6 * Math.exp(-Math.max(0, p[2] - 2) / 70);
    }
    // Lambert: mat chu (+z than xu) va mat sap
    const nl = m[2] * L[0] + m[5] * L[1] + m[8] * L[2];
    const s = shadeEls.current[i];
    if (s?.[0]) s[0].style.opacity = (1 - (0.4 + 0.6 * Math.max(0, nl))) * 0.75;
    if (s?.[1]) s[1].style.opacity = (1 - (0.4 + 0.6 * Math.max(0, -nl))) * 0.75;
  }, []);

  const stopLoop = useCallback(() => {
    const st = state.current;
    cancelAnimationFrame(st.raf);
    st.raf = 0;
    st.stop?.();
    st.stop = null;
  }, []);

  const show = useCallback((values, alpha = 0.85) => {
    stopLoop();
    const st = state.current;
    st.poses = values.map((v, i) => {
      const q = qaxis(0, 0, 1, (i - 1) * 0.5);
      return { p: [IDLE[i][0], IDLE[i][1], COIN.h / 2], q: v === 3 ? q : qmul(q, FLIP) };
    });
    st.poses.forEach((ps, i) => draw(i, ps.p, ps.q, alpha));
  }, [draw, stopLoop]);

  useEffect(() => { show(IDLE_V); return stopLoop; }, [show, stopLoop]);

  useImperativeHandle(ref, () => ({
    prepare(values, seed, releaseY) {
      const z = heightAt(releaseY);
      return tossCoins(values.map((v) => (v === 3 ? 1 : -1)), seed, { x: 0, y: 6, z });
    },
    play(sim, { sound = true } = {}) {
      stopLoop();
      const st = state.current;
      const t0 = performance.now();
      const out = [0, 1, 2].map(() => ({ p: [0, 0, 0], q: [1, 0, 0, 0] }));
      if (sound) st.stop = playImpacts(sim.events);
      return new Promise((resolve) => {
        const frame = () => {
          const now = performance.now();
          const t = Math.min(sim.duration, (now - t0) / 1000);
          for (let i = 0; i < sim.coins; i += 1) {
            sampleAt(sim, i, t, out[i]);
            const q = sim.flips[i] ? qmul(out[i].q, FLIP) : out[i].q;
            draw(i, out[i].p, q, Math.min(1, t / 0.04));
            st.poses[i] = { p: [...out[i].p], q };
          }
          if (t >= sim.duration) { st.raf = 0; resolve(); return; }
          st.raf = requestAnimationFrame(frame);
        };
        st.raf = requestAnimationFrame(frame);
      });
    },
    restPoint() {
      const ps = state.current.poses;
      if (!ps.length) return project(0, 0, 0);
      const c = ps.reduce((a, s) => [a[0] + s.p[0] / ps.length, a[1] + s.p[1] / ps.length], [0, 0]);
      return project(c[0], c[1], 0);
    },
    // Ban tay quet: xu bi day truot tren mat mam ve diem giua (co ma sat -> nhanh dan roi dung), dat phang lai,
    // roi bi nhac len chui vao nam tay (mo dan)
    gather() {
      stopLoop();
      const st = state.current;
      const from = st.poses.map((s) => ({ p: [...s.p], q: [...s.q] }));
      if (!from.length) return Promise.resolve();
      const c = from.reduce((a, s) => [a[0] + s.p[0] / from.length, a[1] + s.p[1] / from.length], [0, 0]);
      const t0 = performance.now();
      const SLIDE = 0.26;
      const LIFT = 0.18;
      return new Promise((resolve) => {
        const frame = () => {
          const now = performance.now();
          const t = (now - t0) / 1000;
          from.forEach((s, i) => {
            const d = (2 - i) * 0.03;
            const u = Math.max(0, Math.min(1, (t - d) / SLIDE));
            const e = u * u * (3 - 2 * u);
            const up = Math.max(0, Math.min(1, (t - SLIDE - d) / LIFT));
            const p = [s.p[0] + (c[0] - s.p[0]) * e * 0.85, s.p[1] + (c[1] - s.p[1]) * e * 0.85, s.p[2] + up * up * 40];
            draw(i, p, s.q, 1 - up);
          });
          if (t >= SLIDE + LIFT + 0.07) { st.raf = 0; st.poses = []; resolve(); return; }
          st.raf = requestAnimationFrame(frame);
        };
        st.raf = requestAnimationFrame(frame);
      });
    },
    show,
    stop: stopLoop,
  }), [draw, show, stopLoop]);

  return (
    <div
      className="relative"
      style={{ width: TRAY_W, height: TRAY_H, perspective: `${PERSP}px`, perspectiveOrigin: `${OX}px ${OY}px` }}
    >
      <div className="absolute" style={{ left: OX, top: OY, width: 0, height: 0, transformStyle: "preserve-3d", transform: `rotateX(${(TILT * 180) / Math.PI}deg)` }}>
        {/* mam go son mai: long mam + gioi han thanh mam */}
        <span
          aria-hidden="true"
          className="absolute rounded-full bg-[radial-gradient(circle_at_50%_40%,#3b1d0e,#1f0f07_62%,#120804_100%)] shadow-[inset_0_0_30px_rgba(0,0,0,0.85),0_0_40px_rgba(251,191,36,0.08)] ring-[6px] ring-[#4a2a12]/90"
          style={{ left: -TRAY.R - 6, top: -TRAY.R - 6, width: (TRAY.R + 6) * 2, height: (TRAY.R + 6) * 2 }}
        />
        <span aria-hidden="true" className="absolute rounded-full border border-amber-200/15" style={{ left: -TRAY.R - 12, top: -TRAY.R - 12, width: (TRAY.R + 12) * 2, height: (TRAY.R + 12) * 2 }} />
        {[0, 1, 2].map((i) => (
          <span
            key={`s${i}`}
            ref={(el) => { shadowEls.current[i] = el; }}
            aria-hidden="true"
            className="absolute rounded-full bg-[radial-gradient(circle,rgba(0,0,0,0.9)_45%,rgba(0,0,0,0.45)_70%,transparent_100%)]"
            style={{ left: -COIN.r * 1.15, top: -COIN.r * 1.15, width: COIN.r * 2.3, height: COIN.r * 2.3, opacity: 0 }}
          />
        ))}
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            ref={(el) => { coinEls.current[i] = el; }}
            aria-hidden="true"
            className="absolute"
            style={{ left: -COIN.r, top: -COIN.r, width: COIN.r * 2, height: COIN.r * 2, transformStyle: "preserve-3d", opacity: 0 }}
          >
            {/* do day: 3 lop dong thau toi o giua 2 mat (nhin thay khi xu nghieng / lan bang canh) */}
            {[-0.25, 0, 0.25].map((z) => (
              <span key={z} className="absolute inset-0 rounded-full bg-[#5b3d0c]" style={{ transform: `translateZ(${z * COIN.h}px)` }} />
            ))}
            <CoinFace yang shadeRef={(el) => { (shadeEls.current[i] ??= [])[0] = el; }} />
            <CoinFace yang={false} back shadeRef={(el) => { (shadeEls.current[i] ??= [])[1] = el; }} />
          </span>
        ))}
      </div>
    </div>
  );
}));

export default CoinTray;
