"use client";

// San khau Tarot: khong khi huyen bi (suong, nen, vong ma phap, tan lua) + xao bai, chia bai,
// "ban tay quy" co khop (CreepyHand: ngon co duoi that) tha xuong, cam mong vao day la, cao nguoc len -> 4 vet cao
// toe mau, mat sau rach thanh dai bi giat di -> lo mat truoc (khong lat xoay).
// Chi CSS + SVG + framer-motion (khong WebGL). Anh: /tarot/back.webp (mat sau), /tarot/cards/*.webp (Rider–Waite–Smith).
// prefers-reduced-motion -> bo tay / xao / mau, hien mat truoc ngay.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useAnimate } from "framer-motion";
import { CARD_BACK } from "@/lib/tarot";
import useReducedMotion from "../_lib/useReducedMotion";
import CreepyHand, { HAND_RATIO, RAKE, RAKE_TIPS } from "./CreepyHand";

const FAN = [-27, -18, -9, 0, 9, 18, 27];
const EMBERS = Array.from({ length: 14 }, (_, i) => ({ left: (i * 37 + 11) % 100, delay: (i * 0.73) % 6, dur: 5 + ((i * 1.7) % 4), size: 2 + (i % 3) }));
const SPARKS = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2;
  const r = 46 + ((i * 13) % 30);
  return { x: Math.cos(a) * r, y: Math.sin(a) * r, s: 3 + (i % 3) };
});
const easeOut = [0.22, 1, 0.36, 1];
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
      whileTap={{ scale: 0.97 }}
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

/** 1 la bai: mat sau bi cao rach toe mau -> mat truoc (anh RWS, xoay 180° neu nguoc), vien vang (An Chinh) / bac (An Phu). */
const CARD_W = (n) => (n > 5 ? "w-[66px] sm:w-[86px]" : n > 3 ? "w-[84px] sm:w-[104px]" : "w-[96px] sm:w-[118px]");
const DEFAULT_MARKS = [31, 45, 59, 72]; // % be ngang (khi khong co ban tay)
const RAKE_FROM = 0.86; // vet cao: tu 86% chieu cao (day) keo nguoc len 10% (huong ve phia canh tay)
const RAKE_TO = 0.1;
const RAKE_S = 0.42; // giay - khop voi nhip tay keo
const seeded = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** 4 vet cao (ranh sau + mau tuoi) ve dan tu day len, git mau van ra hai ben, mau nho giot. */
function ClawMarks({ marks, opened, seed }) {
  const lo = RAKE_FROM * 100;
  const hi = RAKE_TO * 100;
  return (
    <motion.span initial={false} animate={{ opacity: opened ? 0 : 1 }} transition={{ duration: 0.35 }} aria-hidden="true" className="pointer-events-none absolute inset-0 z-[3]">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
        {marks.map((x, k) => {
          const d = `M${x} ${lo} Q${x + 1.6 - seeded(seed + k) * 3} ${(lo + hi) / 2} ${x - 2 - seeded(seed + k + 9) * 2} ${hi}`;
          const tr = { duration: RAKE_S, ease: [0.5, 0, 0.9, 0.5], delay: k * 0.015 };
          return (
            <g key={k}>
              <motion.path d={d} fill="none" stroke="#1a0303" strokeWidth={5.5} strokeLinecap="round" vectorEffect="non-scaling-stroke" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={tr} />
              <motion.path d={d} fill="none" stroke="#7f1d1d" strokeWidth={3.4} strokeLinecap="round" vectorEffect="non-scaling-stroke" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={tr} />
              <motion.path d={d} fill="none" stroke="#ef4444" strokeWidth={1.2} strokeLinecap="round" vectorEffect="non-scaling-stroke" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={tr} />
            </g>
          );
        })}
      </svg>
      {marks.flatMap((x, k) => [0.25, 0.5, 0.75].map((f, n) => {
        const y = lo + (hi - lo) * f;
        const r = seeded(seed * 7 + k * 3 + n);
        const dir = r < 0.5 ? -1 : 1;
        const size = 2 + Math.round(r * 4);
        return (
          <motion.span
            key={`${k}-${n}`}
            initial={{ opacity: 0, x: 0, y: 0, scale: 0.4 }}
            animate={{ opacity: [0, 1, 1, 0.85], x: dir * (6 + r * 14), y: [0, -6 - r * 8, 10 + r * 26], scale: [0.4, 1.2, 1] }}
            transition={{ duration: 0.75, ease: "easeOut", delay: RAKE_S * f + 0.02 }}
            className="absolute rounded-full bg-[radial-gradient(circle_at_35%_30%,#f87171,#991b1b_55%,#450a0a)]"
            style={{ left: `${x}%`, top: `${y}%`, width: size, height: size + 1, marginLeft: -size / 2 }}
          />
        );
      }))}
    </motion.span>
  );
}

/** Mau con dong lai tren mat la sau khi bi xe: vet chay tu mep tren + vai giot ban. */
function BloodResidue({ marks, seed }) {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 z-[2] overflow-hidden rounded-xl">
      {marks.map((x, k) => {
        const r = seeded(seed + k * 5);
        return (
          <motion.span
            key={k}
            initial={{ height: 0 }}
            animate={{ height: `${10 + r * 22}%` }}
            transition={{ duration: 1.6 + r, ease: [0.2, 0.7, 0.3, 1], delay: 0.15 + k * 0.08 }}
            className="absolute top-0 rounded-b-full bg-gradient-to-b from-[#450a0a] via-[#991b1b] to-[#dc2626] opacity-90 shadow-[0_0_4px_rgba(127,29,29,0.8)]"
            style={{ left: `${x - 1}%`, width: 2 + Math.round(r * 2) }}
          />
        );
      })}
      {[0, 1, 2, 3, 4].map((n) => {
        const r = seeded(seed * 3 + n);
        return <span key={`s${n}`} className="absolute rounded-full bg-[#7f1d1d] opacity-80" style={{ left: `${8 + r * 84}%`, top: `${4 + seeded(seed + n * 11) * 30}%`, width: 2 + r * 3, height: 2 + r * 3 }} />;
      })}
      <span className="absolute inset-0 shadow-[inset_0_0_14px_rgba(127,29,29,0.55)]" />
    </span>
  );
}

/** Mep rach rang cua o tai x (%) - doc tu tren xuong. */
function tornEdge(x, seed) {
  const pts = [];
  for (let y = 0; y <= 100; y += 6) pts.push([Math.max(0, Math.min(100, x + (seeded(seed + y) - 0.5) * 5)), y]);
  return pts;
}
/** Mat sau xe thanh dai doc theo vet cao, giat len theo tay roi roi lat vat xuong. */
function TornBack({ marks, seed }) {
  const cuts = [...marks].sort((a, b) => a - b);
  const edges = [[[0, 0], [0, 100]], ...cuts.map((x, k) => tornEdge(x, seed + k * 31)), [[100, 0], [100, 100]]];
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 z-[4]">
      {edges.slice(0, -1).map((left, k) => {
        const right = edges[k + 1];
        const poly = [...left, ...[...right].reverse()].map(([x, y]) => `${x.toFixed(1)}% ${y}%`).join(", ");
        const r = seeded(seed + k * 13);
        const dir = k < edges.length / 2 - 1 ? -1 : 1;
        return (
          <motion.span
            key={k}
            initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
            animate={{ x: [0, dir * 3, dir * (18 + r * 30)], y: [0, -22 - r * 14, 150 + r * 60], rotate: [0, dir * (4 + r * 6), dir * (25 + r * 40)], opacity: [1, 1, 0] }}
            transition={{ duration: 0.95, times: [0, 0.22, 1], ease: "easeIn", delay: k * 0.035 }}
            className="absolute inset-0 overflow-hidden rounded-xl"
            style={{ clipPath: `polygon(${poly})`, transformOrigin: `${(left[0][0] + right[0][0]) / 2}% 0%` }}
          >
            <Back />
            <span className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(127,29,29,0.35),transparent_40%)]" />
          </motion.span>
        );
      })}
    </span>
  );
}

function StageCard({ item, index, opened, marks, queued, liftRef, count, reduce }) {
  const { card, reversed, position } = item;
  const major = card.arcana === "major";
  const clawed = !!marks;
  const cuts = marks || DEFAULT_MARKS;
  const seed = index * 17 + 3;
  return (
    <motion.div
      initial={{ opacity: 0, y: -150, scale: 0.55, rotate: (index % 2 ? 1 : -1) * 24 }}
      animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
      transition={{ type: "spring", stiffness: 170, damping: 19, delay: 0.08 + index * 0.16 }}
      className={`flex flex-col items-center gap-1.5 ${CARD_W(count)}`}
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
          {opened && !reduce && <BloodResidue marks={cuts} seed={seed} />}
          {!opened && (
            <span
              className={`absolute inset-0 z-[2] overflow-hidden rounded-xl shadow-[0_10px_30px_rgba(0,0,0,0.7)] ring-1 transition-[box-shadow] duration-300 ${queued ? "shadow-[0_0_28px_rgba(167,139,250,0.55)] ring-violet-300/60" : "ring-slate-200/25 group-hover:shadow-[0_0_24px_rgba(203,213,225,0.35)]"}`}
            >
              <Back />
              <span className="absolute inset-0 bg-[linear-gradient(115deg,transparent_35%,rgba(255,255,255,0.14)_50%,transparent_65%)] bg-[length:250%_100%] bg-[position:120%_0] transition-[background-position] duration-700 group-hover:bg-[position:-20%_0]" />
            </span>
          )}
          {opened && !reduce && <TornBack marks={cuts} seed={seed} />}
          {clawed && !reduce && <ClawMarks marks={cuts} opened={opened} seed={seed} />}
        </div>
      </div>
      <AnimatePresence>
        {opened && (
          <motion.span initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }} className="text-center leading-tight">
            <span className={`block text-xs font-medium ${major ? "text-amber-100" : "text-slate-100"}`}>{card.name}</span>
            {reversed && <span className="mt-0.5 inline-block rounded-full border border-blood-500/40 px-1.5 text-[10px] text-red-200">Ngược</span>}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/** Mau ban toe ra khi mat sau bi xe (quang vang neu An Chinh). */
function Burst({ x, y, gold }) {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute z-30" style={{ left: x, top: y }}>
      <motion.span
        initial={{ opacity: 0.9, scale: 0.2 }}
        animate={{ opacity: 0, scale: 2.4 }}
        transition={{ duration: 0.8, ease: "easeOut" }}
        className={`absolute -left-10 -top-10 size-20 rounded-full ${gold ? "bg-[radial-gradient(circle,rgba(251,191,36,0.5),rgba(153,27,27,0.35)_45%,transparent_70%)]" : "bg-[radial-gradient(circle,rgba(220,38,38,0.5),transparent_65%)]"}`}
      />
      {SPARKS.map((s, i) => (
        <motion.span
          key={i}
          initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
          animate={{ x: s.x, y: [0, s.y * 0.7, s.y + 40], opacity: [1, 1, 0], scale: [1, 1.1, 0.6] }}
          transition={{ duration: 0.95, ease: "easeOut" }}
          className="absolute rounded-full bg-[radial-gradient(circle_at_35%_30%,#f87171,#991b1b_60%,#450a0a)] shadow-[0_0_6px_rgba(220,38,38,0.8)]"
          style={{ width: s.s + 1, height: s.s + 2, marginLeft: -s.s / 2, marginTop: -s.s / 2 }}
        />
      ))}
    </span>
  );
}

/**
 * reading: { at, cards: [{ card, reversed, position }] } | null
 * flipped: bool[] (da lo mat) · pending: chi so la cho lat (theo thu tu) · onFlip(at, i) luc mat sau bi xe · onDone(i) xong 1 la.
 */
export default function TarotStage({ reading, flipped, pending, onDealt, onFlip, onDone, onShuffle }) {
  const reduce = useReducedMotion();
  const [scope, animate] = useAnimate();
  const handRef = useRef(null);
  const rigRef = useRef(null);
  const liftRefs = useRef([]);
  const handOut = useRef(false);
  const busy = useRef(false);
  const pendingRef = useRef(pending);
  pendingRef.current = pending;
  const [stage, setStage] = useState({ at: null, phase: "idle" }); // phase: idle | shuffle | deal | ready
  const [tick, setTick] = useState(0);
  const [bursts, setBursts] = useState([]);
  const [claws, setClaws] = useState({ at: null, marks: {} }); // vet cao theo la (vi tri 4 mong, % be ngang)
  const at = reading?.at;
  const count = reading?.cards.length || 0;
  // Pha gan voi lan rut: lan rut moi chua kip xu ly -> coi nhu idle (khong lo bai / khong goi onDealt som)
  const phase = at && stage.at === at ? stage.phase : "idle";

  // Moi lan rut moi: xao ~1.2s -> chia bai. Tai truoc anh mat truoc de lat la hien ngay.
  useEffect(() => {
    if (!at) return undefined;
    liftRefs.current = [];
    handOut.current = false;
    setBursts([]);
    setClaws({ at, marks: {} });
    const setPhase = (p) => setStage({ at, phase: p });
    if (reduce) { setPhase("ready"); return undefined; }
    setPhase("shuffle");
    // xao 1.25s -> chia (moi la tre 0.16s, bay ~0.6s) -> ban tay tu lat
    const t1 = setTimeout(() => setPhase("deal"), 1250);
    const t2 = setTimeout(() => setPhase("ready"), 1250 + 650 + count * 160);
    return () => { clearTimeout(t1); clearTimeout(t2); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- count co dinh theo moi lan rut (at)
  }, [at, reduce]);
  // Chia xong -> bao Tarot xep hang lat het (khong can cham)
  const dealtFor = useRef(null);
  useEffect(() => {
    if (phase !== "ready" || !at || dealtFor.current === at) return;
    dealtFor.current = at;
    onDealt?.(at);
  }, [phase, at, onDealt]);
  useEffect(() => {
    reading?.cards.forEach((c) => { const im = new Image(); im.decoding = "async"; im.src = c.card.img; });
  }, [reading]);

  const burstAt = useCallback((i) => {
    const stage = scope.current;
    const el = liftRefs.current[i];
    if (!stage || !el || reduce) return;
    const s = stage.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const id = `${Date.now()}-${i}`;
    setBursts((b) => [...b, { id, x: r.left - s.left + r.width / 2, y: r.top - s.top + r.height * 0.22, gold: reading?.cards[i]?.card.arcana === "major" }]);
    setTimeout(() => setBursts((b) => b.filter((x) => x.id !== id)), 1000);
  }, [scope, reduce, reading]);

  // Ban tay: tha xuong -> cam 4 mong vao day la -> cao nguoc len (vet cao + mau) -> xe mat sau -> rut / sang la ke.
  const runHand = useCallback(async (i) => {
    const stage = scope.current;
    const hand = handRef.current;
    const rig = rigRef.current;
    const el = liftRefs.current[i];
    if (!stage || !hand || !rig || !el) { onFlip(at, i); return; }
    const s = stage.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const k = count > 5 ? 0.75 : 1; // trai nhieu la -> tay nhanh hon
    const hw = Math.max(150, r.width * 1.7);
    const hh = hw * HAND_RATIO;
    const left = r.left - s.left;
    // tam 4 mong dat giua be ngang la; doc: tu day (RAKE_FROM) keo len (RAKE_TO)
    const x = left + r.width / 2 - RAKE.x * hw;
    const yAt = (f) => r.top - s.top + r.height * f - RAKE.y * hh;
    const yLow = yAt(RAKE_FROM);
    const yHigh = yAt(RAKE_TO);
    // vet cao nam dung duoi tung mong
    const marks = RAKE_TIPS.map((t) => Math.max(6, Math.min(94, ((x + t.x * hw - left) / r.width) * 100)));
    const side = i % 2 ? 1 : -1;
    hand.style.width = `${hw}px`;
    if (!handOut.current) {
      rig.snap("claw");
      rig.twitch(true);
      await animate(hand, { x: x + side * 30, y: -hh, opacity: 0, rotate: side * 8 }, { duration: 0 });
      rig.pose("open", { speed: 0.8, maxMs: 900 });
      await animate(hand, { x, y: yLow - 34, opacity: 1, rotate: 0 }, { duration: 0.85 * k, ease: easeOut });
    } else {
      rig.twitch(true);
      rig.pose("claw", { speed: 1.2 });
      await animate(hand, { x, y: yLow - 50, rotate: 0 }, { duration: 0.45 * k, ease: "easeInOut" });
      rig.pose("open", { speed: 1.5 });
      await sleep(120 * k);
    }
    handOut.current = true;
    rig.twitch(false);
    // khung lai, cam mong xuong: la lun nhe vi bi an
    await Promise.all([
      animate(hand, { y: yLow }, { duration: 0.18 * k, ease: "easeIn" }),
      rig.pose("rake", { speed: 2, maxMs: 260 }),
    ]);
    animate(el, { y: 3, scale: 0.97 }, { duration: 0.08 });
    await sleep(110 * k);
    // cao nguoc len (keo ve phia canh tay): vet cao ve dan theo mong, la bi giat theo
    setClaws((c) => (c.at === at ? { at, marks: { ...c.marks, [i]: marks } } : c));
    rig.twitch(true);
    await Promise.all([
      animate(hand, { y: yHigh, rotate: side * 2 }, { duration: RAKE_S, ease: [0.5, 0, 0.9, 0.5] }),
      animate(el, { y: [3, -9, 0], x: [0, -2, 2, -1, 0], scale: [0.97, 1.01, 1], rotate: [0, -side * 2, 0] }, { duration: RAKE_S + 0.12 }),
    ]);
    rig.twitch(false);
    // xe mat sau: tay nam lai (giat manh giay rach) roi vung xoe ra
    onFlip(at, i);
    burstAt(i);
    await Promise.all([
      animate(hand, { y: yHigh - 46, rotate: 0 }, { duration: 0.26, ease: "easeOut" }),
      rig.pose("fist", { speed: 1.8, maxMs: 260 }),
    ]);
    rig.pose("open", { speed: 1.6 });
    await animate(hand, { x: [x, x + side * 6, x - side * 4, x], rotate: [0, side * 5, -side * 3, 0] }, { duration: 0.3 * k });
    if (pendingRef.current.length <= 1) {
      rig.twitch(true);
      rig.pose("relaxed", { speed: 0.9 });
      await animate(hand, { y: -hh - 20, opacity: 0, rotate: -side * 6 }, { duration: 0.7, ease: [0.55, 0, 0.8, 0.4] });
      rig.twitch(false);
      handOut.current = false;
    }
  }, [scope, animate, at, count, onFlip, burstAt]);

  const next = pending[0];
  useEffect(() => {
    if (next == null || phase !== "ready" || busy.current) return;
    busy.current = true;
    let stale = false;
    (async () => {
      try {
        if (reduce) onFlip(at, next);
        else await runHand(next);
      } catch {
        onFlip(at, next);
      } finally {
        busy.current = false;
        if (!stale) onDone(next);
        setTick((t) => t + 1);
      }
    })();
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chi chay lai khi la dau hang doi / pha / luot doi
  }, [next, phase, tick]);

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
            <p className="text-center font-serif text-sm italic tracking-wide text-stone-300/90">Tĩnh tâm, nghĩ về câu hỏi… rồi chạm vào bộ bài</p>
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
                  marks={claws.at === at ? claws.marks[i] : undefined}
                  queued={pending.includes(i)}
                  count={count}
                  reduce={reduce}
                  liftRef={(el) => { liftRefs.current[i] = el; }}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {bursts.map((b) => <Burst key={b.id} x={b.x} y={b.y} gold={b.gold} />)}

      {!reduce && (
        <div ref={handRef} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 z-20 w-[150px] opacity-0 will-change-transform">
          <div className="tarot-wisp absolute inset-x-[-10%] top-[5%] h-[50%] rounded-full bg-[radial-gradient(ellipse,rgba(203,213,225,0.14),transparent_60%)]" />
          <div className="absolute inset-x-[10%] top-[52%] h-[30%] rounded-full bg-[radial-gradient(ellipse,rgba(167,139,250,0.22),transparent_65%)]" />
          <CreepyHand ref={rigRef} initial="claw" className="relative" />
        </div>
      )}
    </div>
  );
}
