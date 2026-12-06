"use client";

// San khau Tarot: khong khi huyen bi (suong, nen, vong ma phap, tan lua) + xao bai, chia bai,
// "ban tay quy" co khop (CreepyHand: ngon co duoi that) tha xuong, xoe ngon, nhon mep la, nhac len, lat, buong.
// Chi CSS + SVG + framer-motion (khong WebGL). Anh: /tarot/back.webp (mat sau), /tarot/cards/*.webp (Rider–Waite–Smith).
// prefers-reduced-motion -> bo tay / xao, lat ngay.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useAnimate } from "framer-motion";
import { CARD_BACK } from "@/lib/tarot";
import useReducedMotion from "../_lib/useReducedMotion";
import CreepyHand, { GRAB, HAND_RATIO } from "./CreepyHand";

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

/** 1 la bai: lat 3D, mat truoc la anh RWS (xoay 180° neu nguoc), vien vang (An Chinh) / bac (An Phu). */
const CARD_W = (n) => (n > 5 ? "w-[66px] sm:w-[86px]" : n > 3 ? "w-[84px] sm:w-[104px]" : "w-[96px] sm:w-[118px]");

function StageCard({ item, index, flipped, queued, liftRef, count }) {
  const { card, reversed, position } = item;
  const major = card.arcana === "major";
  return (
    <motion.div
      initial={{ opacity: 0, y: -150, scale: 0.55, rotate: (index % 2 ? 1 : -1) * 24 }}
      animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
      transition={{ type: "spring", stiffness: 170, damping: 19, delay: 0.08 + index * 0.16 }}
      className={`flex flex-col items-center gap-1.5 ${CARD_W(count)}`}
    >
      <span className="line-clamp-1 text-center text-[10px] uppercase tracking-[0.12em] text-stone-400">{position}</span>
      <div ref={liftRef} className="w-full [perspective:900px]">
        <div
          role="img"
          aria-label={flipped ? `${position}: ${card.name}${reversed ? " (ngược)" : ""}` : `${position}: lá úp`}
          className="group relative block aspect-[7/12] w-full rounded-xl"
        >
          <motion.span
            initial={false}
            animate={{ rotateY: flipped ? 180 : 0 }}
            transition={{ duration: 0.75, ease: easeOut }}
            style={{ transformStyle: "preserve-3d" }}
            className="absolute inset-0 rounded-xl"
          >
            <span
              style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}
              className={`absolute inset-0 overflow-hidden rounded-xl shadow-[0_10px_30px_rgba(0,0,0,0.7)] ring-1 transition-[box-shadow] duration-300 ${queued ? "shadow-[0_0_28px_rgba(167,139,250,0.55)] ring-violet-300/60" : "ring-slate-200/25 group-hover:shadow-[0_0_24px_rgba(203,213,225,0.35)]"}`}
            >
              <Back />
              <span className="absolute inset-0 bg-[linear-gradient(115deg,transparent_35%,rgba(255,255,255,0.14)_50%,transparent_65%)] bg-[length:250%_100%] bg-[position:120%_0] transition-[background-position] duration-700 group-hover:bg-[position:-20%_0]" />
            </span>
            <span
              style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden", transform: "rotateY(180deg)" }}
              className={`absolute inset-0 overflow-hidden rounded-xl bg-black ring-1 ${major ? "shadow-[0_0_26px_-2px_rgba(251,191,36,0.6)] ring-amber-300/70" : "shadow-[0_0_22px_-4px_rgba(226,232,240,0.55)] ring-slate-200/60"}`}
            >
              {flipped && (
                // eslint-disable-next-line @next/next/no-img-element -- webp tinh da toi uu, tai truoc khi lat
                <img
                  src={card.img}
                  alt=""
                  draggable={false}
                  decoding="async"
                  className={`h-full w-full select-none object-cover ${reversed ? "rotate-180" : ""}`}
                />
              )}
            </span>
          </motion.span>
        </div>
      </div>
      <AnimatePresence>
        {flipped && (
          <motion.span initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }} className="text-center leading-tight">
            <span className={`block text-xs font-medium ${major ? "text-amber-100" : "text-slate-100"}`}>{card.name}</span>
            {reversed && <span className="mt-0.5 inline-block rounded-full border border-blood-500/40 px-1.5 text-[10px] text-red-200">Ngược</span>}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/** Tia sang toe ra khi la vua lat. */
function Burst({ x, y, gold }) {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute z-30" style={{ left: x, top: y }}>
      <motion.span
        initial={{ opacity: 0.9, scale: 0.2 }}
        animate={{ opacity: 0, scale: 2.4 }}
        transition={{ duration: 0.8, ease: "easeOut" }}
        className={`absolute -left-10 -top-10 size-20 rounded-full ${gold ? "bg-[radial-gradient(circle,rgba(251,191,36,0.55),transparent_65%)]" : "bg-[radial-gradient(circle,rgba(226,232,240,0.5),transparent_65%)]"}`}
      />
      {SPARKS.map((s, i) => (
        <motion.span
          key={i}
          initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
          animate={{ x: s.x, y: s.y, opacity: 0, scale: 0.3 }}
          transition={{ duration: 0.9, ease: "easeOut" }}
          className={`absolute rounded-full ${gold ? "bg-amber-200 shadow-[0_0_8px_rgba(251,191,36,0.9)]" : "bg-slate-100 shadow-[0_0_8px_rgba(226,232,240,0.9)]"}`}
          style={{ width: s.s, height: s.s, marginLeft: -s.s / 2, marginTop: -s.s / 2 }}
        />
      ))}
    </span>
  );
}

/**
 * reading: { at, cards: [{ card, reversed, position }] } | null
 * flipped: bool[] · pending: chi so la cho lat (theo thu tu) · onFlip(at, i) luc ban tay nhon la · onDone(i) xong 1 la.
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
    setBursts((b) => [...b, { id, x: r.left - s.left + r.width / 2, y: r.top - s.top + r.height / 2, gold: reading?.cards[i]?.card.arcana === "major" }]);
    setTimeout(() => setBursts((b) => b.filter((x) => x.id !== id)), 1000);
  }, [scope, reduce, reading]);

  // Ban tay: tha xuong tren la -> nhon (bop nhe + nhac la) -> lat -> nhac len (sang la ke) hoac rut ve.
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
    // diem nhon (giua mong tro + mong cai) dat vao giua mep tren la bai
    const x = r.left - s.left + r.width / 2 - GRAB.x * hw;
    const y = r.top - s.top + r.height * 0.08 - GRAB.y * hh;
    hand.style.width = `${hw}px`;
    if (!handOut.current) {
      rig.snap("claw");
      rig.twitch(true);
      await animate(hand, { x: x + (i % 2 ? 30 : -30), y: -hh, opacity: 0, rotate: i % 2 ? 8 : -8 }, { duration: 0 });
      rig.pose("open", { speed: 0.8, maxMs: 900 });
      await animate(hand, { x, y: y - 20, opacity: 1, rotate: 0 }, { duration: 0.85 * k, ease: easeOut });
    } else {
      rig.twitch(true);
      rig.pose("claw", { speed: 1.2 });
      await animate(hand, { x, y: y - 44, rotate: 0 }, { duration: 0.45 * k, ease: "easeInOut" });
      rig.pose("open", { speed: 1.5 });
      await animate(hand, { y: y - 20 }, { duration: 0.18 });
    }
    handOut.current = true;
    rig.twitch(false);
    // ha xuong + khep ngon nhon mep la
    await Promise.all([
      animate(hand, { y }, { duration: 0.22 * k, ease: "easeOut" }),
      rig.pose("pinch", { speed: 1.5, maxMs: 400 }),
    ]);
    // nhac la len theo tay
    await Promise.all([
      animate(hand, { y: y - 16, rotate: i % 2 ? 3 : -3 }, { duration: 0.22, ease: "easeOut" }),
      animate(el, { y: -16, rotate: i % 2 ? -3 : 3 }, { duration: 0.22, ease: "easeOut" }),
    ]);
    onFlip(at, i);
    burstAt(i);
    await sleep(220 * k);
    // buong: ngon bung ra, la roi ve cho
    rig.pose("open", { speed: 1.8 });
    animate(el, { y: 0, rotate: 0 }, { type: "spring", stiffness: 320, damping: 15 });
    await animate(hand, { y: y - 48, rotate: 0 }, { duration: 0.28 * k, ease: "easeOut" });
    if (pendingRef.current.length <= 1) {
      rig.twitch(true);
      rig.pose("relaxed", { speed: 0.9 });
      await animate(hand, { y: -hh - 20, opacity: 0, rotate: i % 2 ? -6 : 6 }, { duration: 0.7, ease: [0.55, 0, 0.8, 0.4] });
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
                  flipped={!!flipped[i]}
                  queued={pending.includes(i)}
                  count={count}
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
