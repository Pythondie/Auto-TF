"use client";

// San khau Tarot: khong khi huyen bi (suong, nen, vong ma phap, tan lua) + xao bai, chia bai,
// roi CA BAY canh tay quy (DemonArm: dai, nhieu khop, uon eo) chui ra tu moi phia - so tay theo so la, moi tay 1 la,
// cung luc -> cam mong vao la, cao keo ve phia canh tay -> ranh rach + mau ri theo vet, nam chat, giat rach mat sau.
// Mau theo hanh vi that (lib/blood-plan): khong ban tung toe; ri doc vet cao, chay xuong cham dan (nhot), nho giot o mep.
// Chi CSS + SVG + framer-motion (khong WebGL). Anh: /tarot/back.webp (mat sau), /tarot/cards/*.webp (Rider–Waite–Smith).
// prefers-reduced-motion -> bo tay / xao / mau, hien mat truoc ngay.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CARD_BACK } from "@/lib/tarot";
import useReducedMotion from "../_lib/useReducedMotion";
import { HAND_RATIO, RAKE, RAKE_TIPS, WRIST } from "./CreepyHand";
import DemonArm from "./DemonArm";
import { INWARD, anchorOf, rakePlan, sideFor } from "@/lib/arm-geometry";
import { VB_H, VB_W, bloodPlan } from "@/lib/blood-plan";
import { clawSvg, cutPath, cutsSvg, dataUri, rivuletSvg } from "@/lib/blood-svg";
import { seeded, tearEdges } from "@/lib/burn-field";
import { createCardBody } from "@/lib/card-contact";
import BurningBack, { burnReady, preloadBurn } from "./BurningBack";

const FAN = [-27, -18, -9, 0, 9, 18, 27];
const EMBERS = Array.from({ length: 14 }, (_, i) => ({ left: (i * 37 + 11) % 100, delay: (i * 0.73) % 6, dur: 5 + ((i * 1.7) % 4), size: 2 + (i % 3) }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Mat sau la bai (dung lai 1 anh). */
function Back({ className = "" }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- webp tinh 350x600 da toi uu, dung chung 1 file
    <img
      src={CARD_BACK}
      alt=""
      draggable={false}
      decoding="async"
      className={`h-full w-full select-none rounded-[inherit] object-cover ${className}`}
    />
  );
}

/** Lop nen: suong mu, vong ma phap xoay cham, 2 ngon nen, tan lua bay len. */
export function Atmosphere() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(91,33,182,0.28),transparent_60%),radial-gradient(ellipse_at_50%_110%,rgba(180,83,9,0.22),transparent_55%),linear-gradient(#07060b,#0b0812)]" />
      <div className="tarot-fog absolute -inset-x-1/4 top-1/3 h-2/3 bg-[radial-gradient(ellipse_at_30%_50%,rgba(203,213,225,0.07),transparent_60%),radial-gradient(ellipse_at_75%_60%,rgba(167,139,250,0.08),transparent_55%)]" />
      <svg viewBox="0 0 200 200" className="tarot-sigil absolute left-1/2 top-1/2 size-[min(560px,130%)] text-amber-200/[0.09]">
        <g fill="none" stroke="currentColor" strokeWidth="0.6">
          <circle cx="100" cy="100" r="96" />
          <circle cx="100" cy="100" r="88" strokeDasharray="1 3" />
          <circle cx="100" cy="100" r="62" />
          <polygon points="100,12 168,154 30,66 170,66 32,154" />
          <polygon points="100,38 154,131 46,131" />
          <polygon points="100,162 46,69 154,69" />
          {Array.from({ length: 36 }, (_, i) => {
            const a = (i / 36) * Math.PI * 2;
            return <line key={i} x1={100 + Math.cos(a) * 88} y1={100 + Math.sin(a) * 88} x2={100 + Math.cos(a) * 96} y2={100 + Math.sin(a) * 96} />;
          })}
        </g>
      </svg>
      {EMBERS.map((e, i) => (
        <span
          key={i}
          className="tarot-ember absolute bottom-0 rounded-full bg-amber-300"
          style={{ left: `${e.left}%`, width: e.size, height: e.size, animationDelay: `${e.delay}s`, animationDuration: `${e.dur}s` }}
        />
      ))}
      <Candle className="left-4 sm:left-6" />
      <Candle className="right-4 sm:right-6" tall />
      <div className="absolute inset-0 shadow-[inset_0_0_120px_40px_rgba(0,0,0,0.85)]" />
    </div>
  );
}

function Candle({ className = "", tall = false }) {
  return (
    <div className={`absolute bottom-0 flex flex-col items-center ${className}`}>
      <div className="tarot-halo absolute -top-10 size-24 rounded-full bg-[radial-gradient(circle,rgba(251,191,36,0.32),transparent_65%)]" />
      <div className="tarot-flame h-5 w-2.5 rounded-[50%_50%_50%_50%/65%_65%_35%_35%] bg-[radial-gradient(ellipse_at_50%_75%,#fff7d6_0%,#fcd34d_35%,#f97316_70%,transparent_72%)]" />
      <div className="h-1 w-px bg-stone-800" />
      <div className={`${tall ? "h-16" : "h-11"} w-4 rounded-t-sm bg-gradient-to-r from-stone-400/70 via-stone-200/80 to-stone-500/70`} />
    </div>
  );
}

/** Bo bai xoe quat (cho trai bai) - bam vao de xao. */
function DeckFan({ onClick }) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-label="Xào và rút bài"
      initial="rest"
      animate="rest"
      whileHover="hover"
      className="relative mx-auto block h-[190px] w-[260px] focus-visible:outline-none"
    >
      {FAN.map((deg, i) => (
        <motion.span
          key={deg}
          variants={{ rest: { rotate: deg, y: Math.abs(deg) / 4 }, hover: { rotate: deg * 1.35, y: Math.abs(deg) / 3 - 6 } }}
          transition={{ type: "spring", stiffness: 260, damping: 20, delay: i * 0.015 }}
          className="absolute bottom-0 left-1/2 -ml-[46px] aspect-[7/12] w-[92px] origin-bottom overflow-hidden rounded-lg shadow-[0_8px_24px_rgba(0,0,0,0.6)] ring-1 ring-slate-200/25"
        >
          <Back />
        </motion.span>
      ))}
    </motion.button>
  );
}

/** Xao bai: chia 2 xap, dan qua lai. */
function Shuffling() {
  return (
    <div className="relative mx-auto h-[190px] w-[260px]" role="status" aria-label="Đang xào bài">
      {Array.from({ length: 8 }, (_, i) => {
        const side = i % 2 ? 1 : -1;
        return (
          <motion.span
            key={i}
            initial={{ x: 0, y: -i, rotate: 0 }}
            animate={{ x: [0, side * 58, 0, side * 52, 0, 0], y: [-i, -i - 4, -i, -i - 4, -i, -i], rotate: [0, side * 9, 0, side * 7, 0, 0] }}
            transition={{ duration: 1.15, ease: "easeInOut", delay: i * 0.025, times: [0, 0.22, 0.45, 0.67, 0.88, 1] }}
            className="absolute bottom-0 left-1/2 -ml-[46px] aspect-[7/12] w-[92px] overflow-hidden rounded-lg shadow-[0_6px_18px_rgba(0,0,0,0.6)] ring-1 ring-slate-200/25"
          >
            <Back />
          </motion.span>
        );
      })}
    </div>
  );
}

/** 1 la bai: mat sau bi cao rach -> mat truoc (anh RWS, xoay 180° neu nguoc), vien vang (An Chinh) / bac (An Phu). */
const CARD_W = (n) => (n > 5 ? "w-[66px] sm:w-[86px]" : n > 3 ? "w-[84px] sm:w-[104px]" : "w-[96px] sm:w-[118px]");
const RAKE_FROM = 0.86; // mong cam vao o 86% doc truc (phia xa canh tay) roi keo ve 10% (phia canh tay)
const RAKE_TO = 0.1;
const RAKE_S = 0.42; // giay - khop voi nhip tay keo
const RAKE_EASE = [0.5, 0, 0.9, 0.5];
const DEFAULT_CLAW = { axis: "v", pull: [0, -1], marks: [31, 45, 59, 72].map((x) => ({ x1: x, y1: 86, x2: x, y2: 10 })) };
const VISC = [0.12, 0.72, 0.25, 1]; // mau nhot: chay luc dau roi cham han lai, dong dan
const PULL_DIR = { "0,-1": "to top", "0,1": "to bottom", "-1,0": "to left", "1,0": "to right" };
const toVB = (m) => ({ x1: (m.x1 / 100) * VB_W, y1: (m.y1 / 100) * VB_H, x2: (m.x2 / 100) * VB_W, y2: (m.y2 / 100) * VB_H });
const pct = (v, of) => `${((v / of) * 100).toFixed(3)}%`;
/** clip-path "inset" lo dan theo huong cao: tu diem cam mong (from) ve phia canh tay. */
function revealClip(pull, from) {
  const [px, py] = pull;
  const hide = `${(100 - from * 100).toFixed(1)}%`;
  const cut = (side) => ({ top: `inset(${hide} 0% 0% 0%)`, bottom: `inset(0% 0% ${hide} 0%)`, left: `inset(0% 0% 0% ${hide})`, right: `inset(0% ${hide} 0% 0%)` }[side]);
  const side = py < 0 ? "top" : py > 0 ? "bottom" : px < 0 ? "left" : "right";
  return { from: cut(side), to: "inset(0% 0% 0% 0%)" };
}
// Anh mau (SVG ve san, co filter uot ben trong): raster 1 lan -> chuyen dong chi bang transform / opacity / clip.
const BloodImg = ({ src, className = "", style }) => (
  // eslint-disable-next-line @next/next/no-img-element -- data: URI SVG ve san luc chay, khong qua toi uu anh
  <img src={src} alt="" draggable={false} decoding="sync" className={`pointer-events-none absolute select-none ${className}`} style={style} />
);

/** Luc mong dang keo: ranh rach sau (xo giay sang o mep) ve theo mong; mau ri vao ranh lo dan ngay sau mong. */
function ClawMarks({ claw, opened, seed }) {
  const cuts = useMemo(() => claw.marks.map(toVB), [claw]);
  const src = useMemo(() => dataUri(clawSvg(cuts, claw.axis, seed)), [cuts, claw.axis, seed]);
  const clip = revealClip(claw.pull, RAKE_FROM);
  const ds = cuts.map((c, k) => cutPath(c, claw.axis, (seeded(seed + k) - 0.5) * 1.6));
  return (
    <motion.span initial={false} animate={{ opacity: opened ? 0 : 1 }} transition={{ duration: 0.25 }} aria-hidden="true" className="pointer-events-none absolute inset-0 z-[3]">
      <svg viewBox={`0 0 ${VB_W} ${VB_H}`} className="absolute inset-0 h-full w-full overflow-visible">
        {ds.map((d, k) => {
          const tr = { duration: RAKE_S, ease: RAKE_EASE, delay: k * 0.012 };
          return (
            <g key={k}>
              <motion.path d={d} fill="none" stroke="rgba(214,200,170,0.42)" strokeWidth={2.7} strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={tr} />
              <motion.path d={d} fill="none" stroke="#080202" strokeWidth={1.7} strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={tr} />
            </g>
          );
        })}
      </svg>
      <motion.span
        className="absolute inset-0"
        initial={{ clipPath: clip.from, opacity: 0.6 }}
        animate={{ clipPath: clip.to, opacity: 1 }}
        transition={{ duration: RAKE_S, ease: RAKE_EASE, delay: 0.05 }}
      >
        <BloodImg src={src} className="inset-0 h-full w-full" />
      </motion.span>
    </motion.span>
  );
}

/**
 * Sau khi xe: mau ri doc vet cao (lo theo huong cao + ro dan), roi tung dong chay xuong: moi dong la 1 anh hep,
 * truot tu tren xuong trong khung cat -> dau tron di truoc, cham dan (nhot). Toan bo la transform / opacity / clip.
 */
function BloodFlow({ plan, pull }) {
  const cuts = useMemo(() => dataUri(cutsSvg(plan)), [plan]);
  const rivs = useMemo(() => plan.rivulets.map((r) => ({ r, ...rivuletSvg(r) })).map((x) => ({ ...x, src: dataUri(x.svg) })), [plan]);
  const clip = revealClip(pull, RAKE_FROM);
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 z-[2] overflow-hidden rounded-xl">
      <motion.span className="absolute inset-0" initial={{ clipPath: clip.from, opacity: 0 }} animate={{ clipPath: clip.to, opacity: 1 }} transition={{ duration: 0.55, ease: "easeOut" }}>
        <BloodImg src={cuts} className="inset-0 h-full w-full" />
      </motion.span>
      {rivs.map(({ r, box, src }, k) => (
        <span key={k} className="absolute overflow-hidden" style={{ left: pct(box.x, VB_W), top: pct(box.y, VB_H), width: pct(box.w, VB_W), height: pct(box.h, VB_H) }}>
          <motion.span
            className="absolute inset-0"
            initial={{ transform: "translateY(-100%)" }}
            animate={{ transform: "translateY(0%)" }}
            transition={{ delay: r.delay, duration: r.dur, ease: VISC }}
          >
            <BloodImg src={src} className="inset-0 h-full w-full" />
          </motion.span>
        </span>
      ))}
    </span>
  );
}

/** Giot don lai o mep duoi, phinh tre xuong (hinh qua le khi con dinh) roi dut ra, roi nhu hinh cau (tang toc). */
function Drips({ drips }) {
  return drips.map((d, k) => (
    <motion.span
      key={k}
      aria-hidden="true"
      className="pointer-events-none absolute z-0 rounded-full"
      style={{
        left: pct(d.x, VB_W), top: "100%", width: d.size, height: d.size, marginLeft: -d.size / 2, marginTop: -d.size * 0.55,
        background: "radial-gradient(circle at 34% 28%, rgba(255,235,235,0.9) 0 9%, #9b0d0d 20%, #5a0505 68%, #2a0101)",
        transformOrigin: "50% 0%",
      }}
      initial={{ transform: "translateY(0px) scale(0, 0)", opacity: 1 }}
      animate={{ transform: ["translateY(0px) scale(0, 0)", "translateY(2.5px) scale(0.9, 1.4)", "translateY(60px) scale(1, 1)"], opacity: [1, 1, 0] }}
      transition={{ delay: d.at, duration: 1.2, times: [0, 0.7, 1], ease: ["easeOut", [0.55, 0, 1, 0.45]], repeat: 1, repeatDelay: 1.8 + k * 0.7 }}
    />
  ));
}

const tf = (x, y, r, sx, sy) => `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${r.toFixed(1)}deg) scale(${sx}, ${sy})`;
/**
 * Mat sau xe thanh dai doc theo vet cao, bi tay nam giat ve phia canh tay: dai co lai (boc) roi bien vao bong toi.
 * inner: chi cac dai GIUA cac vet cao bi giat di - 2 dai mep con dinh lai tren la va bi lua dot (BurningBack).
 */
function TornBack({ claw, seed, inner = false }) {
  const { axis, pull } = claw;
  const [px, py] = pull;
  const lo = axis === "v" ? [[0, 0], [0, 100]] : [[0, 0], [100, 0]];
  const hi = axis === "v" ? [[100, 0], [100, 100]] : [[0, 100], [100, 100]];
  const edges = [lo, ...tearEdges(claw, seed), hi];
  const tint = `linear-gradient(${PULL_DIR[`${px},${py}`] || "to top"}, rgba(110,6,6,0.6), transparent 38%)`;
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 z-[4]">
      {edges.slice(0, -1).map((a, k) => {
        if (inner && (k === 0 || k === edges.length - 2)) return null;
        const b = edges[k + 1];
        const poly = [...a, ...[...b].reverse()].map(([x, y]) => `${x.toFixed(1)}% ${y.toFixed(1)}%`).join(", ");
        const r = seeded(seed + k * 13);
        const dir = k < edges.length / 2 - 1 ? -1 : 1;
        const far = 70 + r * 60;
        const mid = axis === "v" ? (a[0][0] + b[0][0]) / 2 : (a[0][1] + b[0][1]) / 2;
        const origin = axis === "v" ? `${mid}% ${py < 0 ? 0 : 100}%` : `${px < 0 ? 0 : 100}% ${mid}%`;
        const along = [0, 10 + r * 8, far];
        const side = [0, 2, 6 + r * 12];
        const rot = [0, 2 + r * 4, 10 + r * 20];
        const peel = [1, 0.86, 0.2];
        const frames = [0, 1, 2].map((n) => (axis === "v"
          ? tf(dir * side[n], py * along[n], dir * rot[n], 1, peel[n])
          : tf(px * along[n], dir * side[n], dir * rot[n], peel[n], 1)));
        return (
          <motion.span
            key={k}
            initial={{ transform: frames[0], opacity: 1 }}
            animate={{ transform: frames, opacity: [1, 1, 0] }}
            transition={{ duration: 0.62, times: [0, 0.28, 1], ease: "easeIn", delay: k * 0.022 }}
            className="absolute inset-0 overflow-hidden rounded-xl"
            style={{ clipPath: `polygon(${poly})`, transformOrigin: origin }}
          >
            <Back />
            <span className="absolute inset-0" style={{ background: tint }} />
          </motion.span>
        );
      })}
    </span>
  );
}

// memo: setState cua san khau (vet cao / lat 1 la / hang doi) chi render lai dung la do, khong giat khung hinh cac tay khac
/**
 * La bai la vat ran tren vai (lib/card-contact): 1 vong rAF tich phan theo dt that, ghi transform thang vao DOM.
 * input(t) tra ve luc an / keo tai thoi diem t (giay tu luc bat dau); tu dung khi la dung yen va het luc.
 */
function driveCard(el, w, h) {
  const body = createCardBody({ w, h });
  let input = () => ({});
  let t0 = performance.now();
  let last = t0;
  let raf = 0;
  let idle = 0;
  const frame = (now) => {
    if (!el.isConnected) { raf = 0; return; } // la da go khoi DOM (doi trai bai / dong app)
    const dt = Math.min(1 / 30, (now - last) / 1000);
    last = now;
    const inp = input((now - t0) / 1000);
    body.step(dt, inp);
    el.style.transform = body.transform();
    const active = (inp.press?.length || 0) + (inp.pull?.length || 0);
    idle = !active && body.resting ? idle + dt : 0;
    raf = idle > 0.25 ? 0 : requestAnimationFrame(frame);
  };
  const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  return {
    /** Doi pha luc tac dung (t tinh lai tu 0). */
    set(fn) { input = fn; t0 = performance.now(); idle = 0; kick(); },
    stop() { cancelAnimationFrame(raf); raf = 0; },
  };
}

const StageCard = memo(function StageCard({ item, index, opened, claw, queued, liftRef, count, reduce }) {
  const { card, reversed, position } = item;
  const major = card.arcana === "major";
  const clawed = !!claw;
  const c = claw || DEFAULT_CLAW;
  const seed = index * 17 + 3;
  const plan = useMemo(() => (opened && !reduce ? bloodPlan(c, seed) : null), [opened, reduce, c, seed]);
  // Lua: chot 1 lan luc la vua bi xe (anh mat sau da tai -> dot 2 dai mep con lai; chua tai -> xe kieu cu)
  const [burn, setBurn] = useState("idle"); // idle | on (dang chay) | done (chay xong) | off (xe kieu cu)
  if (opened && !reduce && burn === "idle") setBurn(burnReady() ? "on" : "off");
  const burning = burn === "on";
  const endBurn = useCallback(() => setBurn("done"), []);
  const quality = count > 5 ? 0.6 : count > 3 ? 0.8 : 1;
  return (
    <motion.div
      initial={{ opacity: 0, y: -150, scale: 0.55, rotate: (index % 2 ? 1 : -1) * 24 }}
      animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
      transition={{ type: "spring", stiffness: 170, damping: 19, delay: 0.08 + index * 0.16 }}
      className={`relative flex flex-col items-center gap-1.5 ${burning ? "z-10" : ""} ${CARD_W(count)}`}
    >
      <span className="line-clamp-1 text-center text-[10px] uppercase tracking-[0.12em] text-stone-400">{position}</span>
      <div ref={liftRef} className="w-full">
        <div
          role="img"
          aria-label={opened ? `${position}: ${card.name}${reversed ? " (ngược)" : ""}` : `${position}: lá úp`}
          className="group relative block aspect-[7/12] w-full rounded-xl"
        >
          {(clawed || opened) && (
            <span className={`absolute inset-0 z-[1] overflow-hidden rounded-xl bg-black ring-1 ${major ? "shadow-[0_0_26px_-2px_rgba(251,191,36,0.6)] ring-amber-300/70" : "shadow-[0_0_22px_-4px_rgba(226,232,240,0.55)] ring-slate-200/60"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- webp tinh da toi uu, tai truoc khi cao */}
              <img src={card.img} alt="" draggable={false} decoding="async" className={`h-full w-full select-none object-cover ${reversed ? "rotate-180" : ""}`} />
            </span>
          )}
          {plan && <BloodFlow plan={plan} pull={c.pull} />}
          {!opened && (
            <span
              className={`absolute inset-0 z-[2] overflow-hidden rounded-xl shadow-[0_10px_30px_rgba(0,0,0,0.7)] ring-1 transition-[box-shadow] duration-300 ${queued ? "shadow-[0_0_28px_rgba(167,139,250,0.55)] ring-violet-300/60" : "ring-slate-200/25 group-hover:shadow-[0_0_24px_rgba(203,213,225,0.35)]"}`}
            >
              <Back />
              <span className="absolute inset-0 bg-[linear-gradient(115deg,transparent_35%,rgba(255,255,255,0.14)_50%,transparent_65%)] bg-[length:250%_100%] bg-[position:120%_0] transition-[background-position] duration-700 group-hover:bg-[position:-20%_0]" />
            </span>
          )}
          {opened && !reduce && <TornBack claw={c} seed={seed} inner={burning || burn === "done"} />}
          {burning && <BurningBack claw={c} seed={seed} quality={quality} onEnd={endBurn} />}
          {clawed && !reduce && <ClawMarks claw={c} opened={opened} seed={seed} />}
          {plan && <Drips drips={plan.drips} />}
        </div>
      </div>
      <AnimatePresence>
        {opened && (
          <motion.span initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }} className="relative z-[1] text-center leading-tight">
            <span className={`block text-xs font-medium ${major ? "text-amber-100" : "text-slate-100"}`}>{card.name}</span>
            {reversed && <span className="mt-0.5 inline-block rounded-full border border-blood-500/40 px-1.5 text-[10px] text-red-200">Ngược</span>}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.div>
  );
});

const MAX_ARMS = 10;
const armCap = (stageWidth) => (stageWidth < 480 ? 5 : MAX_ARMS); // dien thoai: it tay hon cho muot
const ABORT = Symbol("abort");
const rectIn = (el, S) => { const r = el.getBoundingClientRect(); return { left: r.left - S.left, top: r.top - S.top, width: r.width, height: r.height }; };
const flip = () => (Math.random() < 0.5 ? -1 : 1);

/**
 * reading: { at, cards: [{ card, reversed, position }] } | null
 * flipped: bool[] (da lo mat) · pending: chi so la cho lat · onFlip(at, i) luc mat sau bi xe · onDone(i) xong 1 la.
 * Moi la trong hang doi duoc 1 canh tay rieng (toi da 10, dien thoai 5) xu ly song song; het tay ranh thi tay xong truoc rut ve
 * roi chui ra lai lay la con lai.
 */
/** gentle: ban nhe (app "Tarot Oi" tren cua hang) - van xao + chia bai nhung KHONG co canh tay / vet cao / mau / lua:
 *  la tu lat lan luot. Giu chu de than thien + xep hang tuoi thap (IARC) cho cua hang. */
export default function TarotStage({ reading, flipped, pending, onDealt, onFlip, onDone, onShuffle, gentle = false }) {
  const reduce = useReducedMotion();
  const calm = reduce || gentle; // khong mau / tay
  const scope = useRef(null);
  const armRefs = useRef([]);
  const liftRefs = useRef([]);
  // callback ref on dinh theo chi so -> memo cua StageCard / DemonArm khong bi pha moi lan render
  const liftCbs = useRef([]);
  const armCbs = useRef([]);
  const liftRef = (i) => (liftCbs.current[i] ??= (el) => { liftRefs.current[i] = el; });
  const armRef = (k) => (armCbs.current[k] ??= (h) => { armRefs.current[k] = h; });
  const gen = useRef(0); // doi moi lan rut -> tay cu tu huy
  const claimed = useRef(new Set()); // la da co tay nhan
  const busySlots = useRef(new Set()); // tay dang lam
  const pendingRef = useRef(pending);
  pendingRef.current = pending;
  const cb = useRef({ onFlip, onDone });
  cb.current = { onFlip, onDone };
  const [stage, setStage] = useState({ at: null, phase: "idle" }); // phase: idle | shuffle | deal | ready
  const [tick, setTick] = useState(0);
  const [claws, setClaws] = useState({ at: null, marks: {} }); // vet cao theo la: { axis, marks: [{x1,y1,x2,y2}] (%), pull }
  const at = reading?.at;
  const count = reading?.cards.length || 0;
  const arms = calm || !reading ? 0 : Math.min(count, MAX_ARMS);
  // Pha gan voi lan rut: lan rut moi chua kip xu ly -> coi nhu idle (khong lo bai / khong goi onDealt som)
  const phase = at && stage.at === at ? stage.phase : "idle";

  useEffect(() => () => { gen.current += 1; }, []);
  useEffect(() => { if (!calm) preloadBurn(); }, [calm]);
  // Moi lan rut moi: huy tay cu, xao ~1.2s -> chia bai. Tai truoc anh mat truoc de lo la hien ngay.
  useEffect(() => {
    if (!at) return undefined;
    gen.current += 1;
    claimed.current = new Set();
    busySlots.current = new Set();
    armRefs.current.forEach((a) => a?.hide()); // la cu unmount -> liftRefs tu ve null (ref on dinh, khong reset o day)
    setClaws({ at, marks: {} });
    const setPhase = (p) => setStage({ at, phase: p });
    if (reduce) { setPhase("ready"); return undefined; }
    setPhase("shuffle");
    // xao 1.25s -> chia (moi la tre 0.16s, bay ~0.6s) -> cac canh tay tu xe
    const t1 = setTimeout(() => setPhase("deal"), 1250);
    const t2 = setTimeout(() => setPhase("ready"), 1250 + 650 + count * 160);
    return () => { clearTimeout(t1); clearTimeout(t2); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- count co dinh theo moi lan rut (at)
  }, [at, reduce]);
  // Chia xong -> bao Tarot xep hang xe het (khong can cham)
  const dealtFor = useRef(null);
  useEffect(() => {
    if (phase !== "ready" || !at || dealtFor.current === at) return;
    dealtFor.current = at;
    onDealt?.(at);
  }, [phase, at, onDealt]);
  useEffect(() => {
    reading?.cards.forEach((c) => { const im = new Image(); im.decoding = "async"; im.src = c.card.img; });
  }, [reading]);

  // 1 canh tay xe 1 la: chui ra tu mep (vai ngoai khung) -> lo lung tren la -> cam mong -> cao ve phia canh tay
  // -> nam chat -> giat rach mat sau. Tra ve diem "nha" ngoai mep de rut ve.
  const rakeCard = useCallback(async (arm, i, alive) => {
    const guard = async (p) => { const v = await p; if (!alive()) throw ABORT; return v; };
    const stageEl = scope.current;
    const el = liftRefs.current[i];
    if (!stageEl || !el) { cb.current.onFlip(at, i); return { home: null }; }
    const S = stageEl.getBoundingClientRect();
    const rect = rectIn(el, S);
    const all = liftRefs.current.filter(Boolean).map((e) => rectIn(e, S));
    const side = sideFor(rect, all, { width: S.width, height: S.height }, i);
    const k = count > 5 ? 0.8 : 1;
    const hw = Math.max(100, Math.min(230, rect.width * 1.6));
    const hh = hw * HAND_RATIO;
    const plan = rakePlan({ rect, side, hw, hh, tips: RAKE_TIPS, center: RAKE, wrist: WRIST, from: RAKE_FROM, to: RAKE_TO });
    const [dx, dy] = INWARD[side];
    const vert = dx === 0;
    // vai lech ngau nhien doc mep (co the vuot qua goc) -> tay chui xien tu goc, uon de vao dung huong la
    const along = (vert ? rect.left + rect.width / 2 : rect.top + rect.height / 2) + (Math.random() - 0.5) * (vert ? S.width : S.height) * 0.7;
    const A = anchorOf(side, along, S.width, S.height, hw + 60);
    const home = { x: A.x + dx * 40, y: A.y + dy * 40 };
    const [px, py] = plan.pull;
    const lean = (Math.random() - 0.5) * 16;
    arm.show({ side, anchor: A, hw, at: home, theta: plan.theta });
    arm.snap("claw");
    arm.twitch(true);
    arm.writhe(1);
    arm.pose("open", { speed: 0.9, maxMs: 900 });
    // bo toi, lo lung tren la (to hon chut = dang nhac khoi mat ban)
    const hover = { x: plan.wFar.x + px * 14, y: plan.wFar.y + py * 14 };
    await guard(arm.move(hover, { duration: (0.6 + Math.random() * 0.25) * k, ease: [0.3, 0.9, 0.4, 1], rot: lean }));
    arm.twitch(false);
    arm.writhe(0.35);
    // ha xuong, cam mong: la lun nhe
    await guard(Promise.all([
      arm.move(plan.wFar, { duration: 0.15, ease: [0.6, 0, 1, 1], rot: lean * 0.2, f: 6 }),
      arm.pose("rake", { speed: 2, maxMs: 240 }),
    ]));
    // la la vat ran tren vai: mong an xuong (vai lom, la nghieng nhe ve phia bi an)
    const card = driveCard(el, rect.width, rect.height);
    try {
      const tip = (m, end) => ({ x: ((end ? m.x2 : m.x1) / 100 - 0.5) * rect.width, y: ((end ? m.y2 : m.y1) / 100 - 0.5) * rect.height });
      const tips0 = plan.marks.map((m) => tip(m, false));
      const tips1 = plan.marks.map((m) => tip(m, true));
      const PIN = 0.5; // moi mong an ~0,5 lan trong luong la (ca ban tay ~2 lan) -> ma sat tinh giu la
      card.set((tt) => ({ press: tips0.map((p) => ({ ...p, n: PIN * Math.min(1, tt / 0.08) })) }));
      await guard(sleep(80 * k));
      // cao ve phia canh tay: ranh rach + mau ve theo mong, la bi keo giat theo
      setClaws((c) => (c.at === at ? { at, marks: { ...c.marks, [i]: { axis: plan.axis, marks: plan.marks, pull: plan.pull } } } : c));
      arm.twitch(true);
      arm.writhe(0.15);
      // cao: mong truot tren mat sau, luc can xe giay ~1 lan trong luong + giat cuc moi khi mong vuong tho giay (~17 Hz)
      // -> vuot nguong ma sat tinh thi la truot 1 nhip roi dinh lai (stick-slip), keo lech tam thi xoay nhe
      const snag = 13 + Math.random() * 8;
      const ease = (u) => 1 - (1 - u) ** 2.2;
      card.set((tt) => {
        const u = ease(Math.min(1, tt / RAKE_S));
        const at = tips0.map((p, j) => ({ x: p.x + (tips1[j].x - p.x) * u, y: p.y + (tips1[j].y - p.y) * u }));
        if (tt > RAKE_S) return { press: at.map((p) => ({ ...p, n: PIN })) };
        const ph = (tt * snag + 0.3) % 1;
        const d = (1 + (ph < 0.25 ? 0.75 * Math.sin((ph / 0.25) * Math.PI) : 0)) / at.length;
        return { press: at.map((p) => ({ ...p, n: PIN })), pull: at.map((p) => ({ ...p, fx: px * d, fy: py * d })) };
      });
      await guard(arm.move(plan.wNear, { duration: RAKE_S, ease: RAKE_EASE, rot: flip() * 2, f: 7, z: 0.9 }));
      // nam chat mep giay rach (mau ri vao ranh) -> giat
      await guard(Promise.all([arm.pose("fist", { speed: 1.8, maxMs: 230 }), sleep(160)]));
      cb.current.onFlip(at, i);
      // giat: tay nhac len (het luc an), mat sau rach toac -> luc xe giay giat la 1 cu ngan roi ma sat vai ham lai;
      // mep phia giat vong len roi rot xuong nay nhe (lo xo giay + vai). La nam lech cho cu - nhu that.
      const grip = tips1.reduce((a, p) => ({ x: a.x + p.x / tips1.length, y: a.y + p.y / tips1.length }), { x: 0, y: 0 });
      card.set((tt) => (tt < 0.05 ? { pull: [{ ...grip, fx: px * 0.6, fy: py * 0.6 }] } : {}));
      arm.writhe(0.5);
      const yank = (vert ? rect.height : rect.width) * 0.45;
      await guard(arm.move({ x: plan.wNear.x + px * yank, y: plan.wNear.y + py * yank }, { duration: 0.28, ease: [0.2, 0.9, 0.3, 1], rot: flip() * 6, f: 5, z: 0.6, r: 1.6 }));
      return { home };
    } catch (e) {
      card.stop(); // bi ngat giua chung (luc an con tac dung mai) -> dung vong rAF
      throw e;
    }
  }, [scope, at, count]);

  // Moi la trong hang doi -> giao cho 1 tay ranh (cung luc, so le nhau chut cho khoi may moc)
  useEffect(() => {
    if (phase !== "ready" || !at) return;
    const todo = pending.filter((i) => !claimed.current.has(i));
    if (!todo.length) return;
    if (reduce) {
      todo.forEach((i) => { claimed.current.add(i); cb.current.onFlip(at, i); cb.current.onDone(i); });
      return;
    }
    if (gentle) {
      // lat lan luot moi la 0.45s (khong tay); doi lan rut -> gen doi -> bo qua
      const g0 = gen.current;
      todo.forEach((i, k) => {
        claimed.current.add(i);
        setTimeout(() => { if (g0 === gen.current) { cb.current.onFlip(at, i); cb.current.onDone(i); } }, 250 + k * 450);
      });
      return;
    }
    const g = gen.current;
    const alive = () => g === gen.current;
    const cap = Math.min(arms, armCap(scope.current?.getBoundingClientRect().width || 800));
    const retreat = async (arm, home) => {
      arm.twitch(true);
      arm.writhe(1);
      arm.pose("relaxed", { speed: 1.1 });
      await arm.move(home, { duration: 0.5 + Math.random() * 0.2, ease: [0.45, 0, 0.75, 0.5], rot: 0, f: 2.8, z: 0.9 });
      if (alive()) arm.hide();
    };
    let n = 0;
    for (let slot = 0; slot < cap; slot += 1) {
      if (busySlots.current.has(slot)) continue;
      const first = pendingRef.current.find((i) => !claimed.current.has(i));
      if (first == null) break;
      claimed.current.add(first);
      busySlots.current.add(slot);
      const delay = n * 90 + Math.random() * 140;
      n += 1;
      (async () => {
        const arm = armRefs.current[slot];
        let i = first;
        let home = null;
        try {
          await sleep(delay);
          if (!alive()) return;
          while (i != null) {
            if (!arm) cb.current.onFlip(at, i);
            else {
              if (home) await retreat(arm, home); // rut ve mep, chui ra lai (co the tu phia khac) cho la tiep
              if (!alive()) return;
              ({ home } = await rakeCard(arm, i, alive));
            }
            cb.current.onDone(i);
            i = pendingRef.current.find((x) => !claimed.current.has(x)) ?? null;
            if (i != null) claimed.current.add(i);
          }
          if (arm && home && alive()) await retreat(arm, home);
        } catch {
          if (alive() && i != null) { cb.current.onFlip(at, i); cb.current.onDone(i); }
          if (alive()) arm?.hide();
        } finally {
          if (alive()) { busySlots.current.delete(slot); setTick((t) => t + 1); }
        }
      })();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chay lai khi hang doi / pha / tay ranh thay doi
  }, [pending, phase, tick, at, reduce, gentle]);

  return (
    <div
      ref={scope}
      className="relative isolate min-h-[400px] overflow-hidden rounded-3xl border border-white/[0.08] bg-black px-3 pb-16 pt-20 sm:min-h-[430px]"
    >
      <Atmosphere />

      <div className="relative z-10 flex min-h-[290px] flex-col items-center justify-center">
        {!reading ? (
          <div className="flex flex-col items-center gap-4">
            <DeckFan onClick={onShuffle} />
            <p className="text-center font-serif text-sm italic tracking-wide text-stone-300/90">Tĩnh tâm, nghĩ về câu hỏi… rồi chạm vào bộ bài để xào & rút</p>
          </div>
        ) : phase === "shuffle" || phase === "idle" ? (
          <Shuffling key={at} />
        ) : (
          <>
            {reading.question && <p className="mb-4 max-w-md text-center font-serif text-sm italic text-stone-200/90">“{reading.question}”</p>}
            <div className={`flex max-w-[620px] flex-wrap justify-center ${count > 5 ? "gap-2 sm:gap-2.5" : count > 3 ? "gap-2.5 sm:gap-3" : "gap-4 sm:gap-6"}`}>
              {reading.cards.map((item, i) => (
                <StageCard
                  key={`${at}-${i}`}
                  item={item}
                  index={i}
                  opened={!!flipped[i]}
                  claw={claws.at === at ? claws.marks[i] : undefined}
                  queued={pending.includes(i)}
                  count={count}
                  reduce={calm}
                  liftRef={liftRef(i)}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {arms > 0 && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20">
          {Array.from({ length: arms }, (_, k) => <DemonArm key={k} ref={armRef(k)} />)}
        </div>
      )}
      {/* bong toi mep khung: canh tay nhu chui ra tu bong toi */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[25] rounded-3xl shadow-[inset_0_0_70px_26px_rgba(0,0,0,0.9)]" />
    </div>
  );
}
