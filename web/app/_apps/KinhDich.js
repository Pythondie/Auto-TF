"use client";

// Kinh Dich: ban tay quy co khop vo 3 dong xu tren mam, nam lai, lac, hat xoe ngon tung; xu roi xong lai cui xuong
// vo nhat ve -> lap 6 lan (duoi len) -> que chu, hao dong, que bien, que ho.
// Tinh toan tren trinh duyet (lib/iching). Nut AI gui { kind: "iching", lines } toi /api/tarot (luot AI rieng, 3 / ngay).
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Crown, History, RotateCcw, Trash2, WandSparkles } from "lucide-react";
import { LINE_NAMES, LINE_POSITION, TRIGRAMS, castLines, isMoving, isYang, readCast, readingFocus } from "@/lib/iching";
import { useStoredState } from "../_lib/storage";
import { api } from "../_lib/api";
import { fadeVariants } from "../_components/motion";
import useReducedMotion from "../_lib/useReducedMotion";
import Button, { buttonClass } from "../_ui/Button";
import { Atmosphere } from "./TarotStage";
import { FIST, HAND_RATIO, WRIST } from "./CreepyHand";
import DemonArm from "./DemonArm";
import { anchorOf } from "@/lib/arm-geometry";

const easeOut = [0.22, 1, 0.36, 1];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const COIN_X = [-64, 0, 64];
const HAND_W = 180; // px - ban tay nam xu
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
const LUCK_TONE = {
  "Đại cát": "border-amber-300/50 bg-amber-300/[0.12] text-amber-100",
  "Cát": "border-emerald-300/40 bg-emerald-300/[0.08] text-emerald-100",
  "Bình": "border-slate-300/30 bg-white/[0.05] text-slate-200",
  "Cẩn trọng": "border-orange-300/40 bg-orange-300/[0.08] text-orange-100",
  "Hung": "border-blood-500/40 bg-blood-500/[0.1] text-red-200",
};

/** Dong xu co lo vuong: 3 = mat chu (ngua), 2 = mat sap. */
function CoinFace({ yang, back = false }) {
  return (
    <span
      style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden", transform: back ? "rotateY(180deg)" : undefined }}
      className={`absolute inset-0 grid place-items-center rounded-full ring-1 ${yang ? "bg-[radial-gradient(circle_at_35%_30%,#fde68a,#d4a017_45%,#7c5a10_100%)] ring-amber-200/70 shadow-[0_0_14px_rgba(251,191,36,0.45)]" : "bg-[radial-gradient(circle_at_35%_30%,#a8a29e,#57534e_50%,#1c1917_100%)] ring-stone-300/40"}`}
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
    </span>
  );
}

/** Xu bi ban tay vo: truot ve giua mam, nhac len chui vao nam tay. */
const GATHER = (i) => ({ x: [COIN_X[i], COIN_X[i] * 0.15, 0], y: [0, -4, -30], scale: [1, 0.9, 0.55], opacity: [1, 1, 0], rotateX: 0, rotateY: 0 });
const GATHER_T = (i) => ({ duration: 0.42, times: [0, 0.6, 1], ease: "easeIn", delay: (2 - i) * 0.05 });

/** 1 dong xu roi + xoay, dap xuong hien mat; gathered -> bi vo vao nam tay. */
function Coin({ value, i, reduce, gathered }) {
  const yang = value === 3;
  return (
    <motion.span
      initial={reduce ? false : { x: COIN_X[i] * 0.2, y: -150, rotateX: 0, rotateY: 0, opacity: 0, scale: 0.7 }}
      animate={gathered ? GATHER(i) : { x: COIN_X[i], y: 0, rotateX: [0, 540, 720], rotateY: yang ? 1080 : 1260, opacity: 1, scale: 1 }}
      transition={gathered ? GATHER_T(i) : { duration: 0.75, ease: easeOut, delay: i * 0.05, opacity: { duration: 0.15 } }}
      style={{ transformStyle: "preserve-3d" }}
      className="absolute bottom-0 left-1/2 -ml-[26px] size-[52px]"
    >
      <CoinFace yang={yang} />
      <CoinFace yang={!yang} back />
    </motion.span>
  );
}

/** Ve que: lines 0/1 tu duoi len; moving: so hao (1..6) dong. */
export function HexFigure({ lines, moving = [], size = "md" }) {
  const w = size === "sm" ? "w-10" : "w-20";
  const h = size === "sm" ? "h-1" : "h-2";
  return (
    <div className={`flex ${w} flex-col-reverse gap-[3px]`} aria-hidden="true">
      {lines.map((l, i) => {
        const mv = moving.includes(i + 1);
        const tone = mv ? "bg-red-300 shadow-[0_0_8px_rgba(252,165,165,0.8)]" : "bg-amber-100/90";
        return l ? (
          <span key={i} className={`${h} w-full rounded-sm ${tone}`} />
        ) : (
          <span key={i} className={`flex ${h} w-full justify-between`}><span className={`h-full w-[42%] rounded-sm ${tone}`} /><span className={`h-full w-[42%] rounded-sm ${tone}`} /></span>
        );
      })}
    </div>
  );
}

/** 1 hang hao tren san khau (dang dung que). */
function LineRow({ n, value, show }) {
  const yang = isYang(value);
  const mv = isMoving(value);
  const bar = `h-full rounded-sm ${mv ? "bg-red-300 shadow-[0_0_12px_rgba(252,165,165,0.8)]" : "bg-amber-100 shadow-[0_0_10px_rgba(251,191,36,0.45)]"}`;
  return (
    <div className="flex h-7 items-center gap-2">
      <span className="w-10 text-right text-[10px] uppercase tracking-[0.1em] text-stone-500">Hào {n}</span>
      <div className="relative h-3 w-28">
        <span className="absolute inset-0 rounded-sm border border-dashed border-white/[0.08]" />
        <AnimatePresence>
          {show && (
            <motion.span
              initial={{ scaleX: 0, opacity: 0 }}
              animate={{ scaleX: 1, opacity: 1 }}
              transition={{ duration: 0.45, ease: easeOut }}
              className="absolute inset-0 flex justify-between"
            >
              {yang ? (
                <span className={`${bar} w-full`} />
              ) : (
                <>
                  <span className={`${bar} w-[43%]`} />
                  <span className={`${bar} w-[43%]`} />
                </>
              )}
            </motion.span>
          )}
        </AnimatePresence>
      </div>
      <span className={`w-20 text-[10px] ${mv ? "text-red-200" : "text-stone-500"}`}>{show ? `${mv ? (yang ? "○ " : "× ") : ""}${LINE_NAMES[value]}` : ""}</span>
    </div>
  );
}

function HexCard({ hex, moving = [], label, big = false }) {
  if (!hex) return null;
  const up = TRIGRAMS[hex.upper];
  const lo = TRIGRAMS[hex.lower];
  return (
    <div className={`flex gap-3 rounded-2xl border border-white/[0.07] bg-black/30 p-3 ${big ? "sm:p-4" : ""}`}>
      <div className="flex flex-col items-center gap-2">
        <span className={`font-serif leading-none text-amber-100 drop-shadow-[0_0_12px_rgba(251,191,36,0.45)] ${big ? "text-5xl" : "text-3xl"}`}>{hex.han}</span>
        <HexFigure lines={hex.lines} moving={moving} size={big ? "md" : "sm"} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[10px] uppercase tracking-[0.14em] text-stone-500">{label} · Quẻ {hex.number}</div>
        <h4 className={`text-amber-100 ${big ? "text-lg" : "text-base"}`}>{hex.name}</h4>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-stone-400">
          <span className={`rounded-full border px-2 py-0.5 ${LUCK_TONE[hex.luck]}`}>{hex.luck}</span>
          <span>{up.symbol} {up.nature} ({up.element}) trên · {lo.symbol} {lo.nature} ({lo.element}) dưới</span>
        </div>
        <p className="mt-1.5 text-sm font-medium text-stone-200">{hex.gist}</p>
        {big && <p className="mt-1 text-sm leading-relaxed text-stone-300">{hex.meaning}</p>}
        {big && <p className="mt-1.5 rounded-lg bg-amber-300/[0.06] px-2.5 py-1.5 text-sm text-amber-100/90">{hex.advice}</p>}
        {!big && <p className="mt-1 text-xs leading-relaxed text-stone-400">{hex.meaning}</p>}
      </div>
    </div>
  );
}

function IchingAi({ data }) {
  const block = (label, text) => text && (
    <div className="rounded-xl bg-black/25 px-3 py-2">
      <div className="text-[11px] uppercase tracking-[0.12em] text-stone-400">{label}</div>
      <p className="mt-1 text-sm leading-relaxed text-stone-300">{text}</p>
    </div>
  );
  return (
    <motion.section variants={fadeVariants} initial="hidden" animate="show" aria-live="polite" className="rounded-2xl border border-violet-300/25 bg-[radial-gradient(circle_at_0%_0%,color-mix(in_srgb,var(--color-violet-400)_10%,transparent),transparent_60%)] p-4">
      <h3 className="flex items-center gap-1.5 text-sm font-medium text-violet-200"><WandSparkles className="size-4" aria-hidden="true" /> Luận quẻ của AI</h3>
      {data.summary && <p className="mt-2 text-sm leading-relaxed text-stone-200">{data.summary}</p>}
      <div className="mt-3 space-y-2.5">
        {block("Quẻ chủ", data.primary)}
        {block("Hào động", data.moving)}
        {block("Quẻ biến", data.relating)}
      </div>
      {data.answer && (
        <div className="mt-3 rounded-xl border border-amber-300/20 bg-amber-300/[0.05] px-3 py-2.5">
          <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-amber-200/80">Trả lời câu hỏi</div>
          <p className="mt-1 text-sm leading-relaxed text-stone-100">{data.answer}</p>
        </div>
      )}
      {data.advice?.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-stone-300">{data.advice.map((a) => <li key={a}>{a}</li>)}</ul>
      )}
      {data.punchline && <p className="mt-3 rounded-xl border border-pink-300/20 bg-pink-300/[0.05] px-3 py-2 text-sm text-pink-100"><span aria-hidden="true">😆 </span>{data.punchline}</p>}
    </motion.section>
  );
}

export default function KinhDich() {
  const reduce = useReducedMotion();
  const scope = useRef(null);
  const armRef = useRef(null); // canh tay quy (DemonArm): chui ra tu mep, uon eo, ban tay co khop o dau
  const trayRef = useRef(null);
  const runId = useRef(0);
  const [question, setQuestion] = useState("");
  const [cast, setCast] = useState(null); // { at, question, tosses: [{ coins, value }] }
  const [shown, setShown] = useState(0); // so hao da hien
  const [toss, setToss] = useState(-1); // lan tung dang hien dong xu
  const [gathered, setGathered] = useState(false); // xu tren mam da bi tay vo di
  const [busy, setBusy] = useState(false);
  const [ai, setAi] = useState({ status: "idle", data: null, error: "" });
  const [humor, setHumor] = useStoredState("huyenhoc.humor", true);
  const [history, setHistory] = useStoredState("huyenhoc.ichingHistory", []);
  const [showHistory, setShowHistory] = useState(false);
  const [quota, setQuota] = useState(null);
  useEffect(() => {
    let alive = true;
    api("/api/tarot?kind=iching").then((r) => alive && setQuota(r.quota || null)).catch(() => {});
    return () => { alive = false; };
  }, []);
  useEffect(() => () => { runId.current += 1; }, []);
  const limited = quota && !quota.unlimited && Number.isInteger(quota.remaining);
  const exhausted = limited && quota.remaining <= 0;

  const values = cast?.tosses.map((t) => t.value);
  const done = cast && shown >= 6;
  const result = done ? readCast(values) : null;

  // Canh tay quy: chui ra tu mep tren (hoac xien tu 2 ben / goc), uon eo toi mam -> 6 lan vo xu, lac, hat tay tung -> rut ve
  const play = useCallback(async (id, tosses) => {
    const arm = armRef.current;
    const stage = scope.current;
    const tray = trayRef.current;
    const alive = () => runId.current === id;
    if (reduce || !arm || !stage || !tray) {
      setGathered(false);
      setToss(5);
      setShown(6);
      return;
    }
    const s = stage.getBoundingClientRect();
    const t = tray.getBoundingClientRect();
    const hw = HAND_W;
    const hh = hw * HAND_RATIO;
    // (x, y) = goc tren-trai khung ban tay (ngon chi xuong). Long nam tay dat ngay tren mam (xu roi ra tu day)
    const x = t.left - s.left + t.width / 2 - FIST.x * hw;
    const y = t.top - s.top - 24 - FIST.y * hh;
    // long ban tay sat mat mam, ngang tam dong xu (xu cao 52px, nam o day mam)
    const yPick = t.top - s.top + t.height - 30 - FIST.y * hh;
    const wrist = (bx, by) => ({ x: bx + WRIST.x * hw, y: by + WRIST.y * hh });
    const to = (bx, by, rot, opts) => arm.move(wrist(bx, by), { rot, ...opts });
    // vai: mep tren (keo dai qua 2 goc) hoac nua tren mep trai / phai -> canh tay cong de ban tay chi xuong mam
    const pick = Math.random();
    const side = pick < 0.5 ? "top" : pick < 0.75 ? "left" : "right";
    const along = side === "top" ? s.width * (-0.15 + Math.random() * 1.3) : s.height * (0.05 + Math.random() * 0.35);
    const A = anchorOf(side, along, s.width, s.height, hw + 60);
    const home = { x: A.x + (side === "left" ? 40 : side === "right" ? -40 : 0), y: A.y + (side === "top" ? 40 : 0) };
    arm.show({ side, anchor: A, hw, at: home, theta: 0, dir: [0, 1] });
    arm.snap("claw");
    arm.twitch(true);
    arm.writhe(1);
    const castWithHand = async () => {
      arm.pose("open", { speed: 0.8, maxMs: 900 });
      await to(x + 34, yPick - 40, 6, { duration: 0.85, ease: easeOut });
      arm.writhe(0.4);
      for (let i = 0; i < tosses.length; i += 1) {
        if (!alive()) return;
        // cui xuong mam: xoe ngon, quet ngang vo xu ve giua, nam lai -> xu chui vao nam tay
        arm.twitch(true);
        arm.pose("open", { speed: 1.6, maxMs: 300 });
        await to(x + 34, yPick - 14, 6, { duration: i ? 0.26 : 0.2, ease: [0.42, 0, 1, 1], f: 5 });
        arm.pose("claw", { speed: 1.4, maxMs: 380 });
        await to(x - 6, yPick, -4, { duration: 0.26, ease: [0.42, 0, 0.58, 1], f: 5 });
        if (!alive()) return;
        setGathered(true);
        await Promise.all([arm.pose("fist", { speed: 1.8, maxMs: 300 }), to(x, yPick, 0, { duration: 0.18, f: 5 })]);
        await sleep(110);
        // nhac nam tay len cao tren mam (qua da 1 chut roi lang ve)
        await to(x, y, 0, { duration: 0.4, ease: easeOut, r: 1.8, z: 0.55 });
        if (!alive()) return;
        // lac xu trong nam tay: cac nhip ngan, bo loc bac 2 lam no tron va dan hoi nhu co tay that
        arm.twitch(true);
        arm.writhe(0.7);
        const beat = (i ? 0.36 : 0.5) / 5;
        for (const [dy, r] of [[-8, -7], [2, 6], [-6, -5], [1, 4], [0, 0]]) await to(x, y + dy, r, { duration: beat, ease: [0.42, 0, 0.58, 1], f: 6, z: 0.5 });
        arm.twitch(false);
        arm.writhe(0.4);
        if (!alive()) return;
        // nhac len, hat xuong, xoe ngon tha xu
        await to(x, y - 16, -6, { duration: 0.14, ease: easeOut, f: 7 });
        arm.pose("throw", { speed: 2.4, maxMs: 300 });
        setGathered(false);
        setToss(i);
        await to(x, y + 8, 7, { duration: 0.14, ease: [0.42, 0, 1, 1], f: 7, r: 1.4 });
        to(x, y, 0, { duration: 0.3 });
        await sleep(360);
        if (!alive()) return;
        // xu nam yen -> hao hien; tay lo lung, ngon co giat cho lan nhat tiep
        arm.twitch(true);
        arm.pose("claw", { speed: 1.1 });
        await sleep(320);
        setShown(i + 1);
        await sleep(i === tosses.length - 1 ? 150 : 180);
      }
      if (alive()) {
        arm.twitch(true);
        arm.writhe(1);
        arm.pose("relaxed", { speed: 0.9 });
        const back = { x: home.x - WRIST.x * hw, y: home.y - WRIST.y * hh };
        await to(back.x, back.y, -6, { duration: 0.75, ease: [0.45, 0, 0.75, 0.5], f: 2.8, z: 0.9 });
        if (alive()) arm.hide();
      }
    };
    try {
      await castWithHand();
    } finally {
      if (!alive()) arm.twitch(false); // bi huy giua chung (Gieo lai / gieo moi)
    }
  }, [scope, reduce]);

  const startCast = async () => {
    if (busy) return;
    const id = (runId.current += 1);
    const tosses = castLines();
    const at = Date.now();
    const q = question.trim();
    setCast({ at, question: q, tosses });
    setShown(0);
    setToss(-1);
    setGathered(false);
    setAi({ status: "idle", data: null, error: "" });
    setShowHistory(false);
    setBusy(true);
    try {
      await nextFrame(); // san khau co the vua hien lai (dong Lich su) -> cho ref gan xong
      if (runId.current !== id) return;
      await play(id, tosses);
    } finally {
      if (runId.current === id) {
        setShown(6);
        setBusy(false);
        const r = readCast(tosses.map((x) => x.value));
        setHistory((h) => [{ at, question: q, values: r.values, primary: r.primary.number, relating: r.relating?.number || null }, ...(Array.isArray(h) ? h : [])].slice(0, 20));
      }
    }
  };

  const reset = () => {
    runId.current += 1;
    setCast(null);
    setShown(0);
    setToss(-1);
    setGathered(false);
    setBusy(false);
    setAi({ status: "idle", data: null, error: "" });
    armRef.current?.hide();
  };

  const askAi = async () => {
    if (!result || ai.status === "loading") return;
    setAi({ status: "loading", data: null, error: "" });
    try {
      const res = await api("/api/tarot", { method: "POST", body: JSON.stringify({ kind: "iching", question: cast.question, lines: values, humor }) });
      if (res.quota) setQuota(res.quota);
      setAi({ status: "done", data: res.reading, error: "" });
      setHistory((h) => (Array.isArray(h) ? h : []).map((x) => (x.at === cast.at ? { ...x, ai: res.reading?.answer || "" } : x)));
    } catch (err) {
      if (err.data?.quota) setQuota(err.data.quota);
      setAi({ status: "error", data: null, error: err.message || "Không gọi được AI", code: err.code });
    }
  };

  const coins = cast && toss >= 0 ? cast.tosses[toss].coins : null;

  return (
    <div className="flex flex-col gap-3">
      <section className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3">
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-[180px] flex-1 flex-col gap-1 text-xs text-stone-400">
            Điều bạn muốn hỏi (không bắt buộc)
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && startCast()}
              maxLength={300}
              placeholder="VD: Có nên đổi việc trong năm nay?"
              className="h-9 rounded-xl border border-white/[0.08] bg-black/30 px-3 text-sm text-stone-100 placeholder:text-stone-600 focus:border-accent-400/50 focus:outline-none"
            />
          </label>
          <Button variant="primary" size="sm" busy={busy} onClick={startCast} data-testid="iching-cast">
            <span aria-hidden="true">☯</span> Gieo quẻ
          </Button>
          <Button variant="ghost" size="sm" icon={History} aria-label="Lịch sử gieo quẻ" aria-pressed={showHistory} onClick={() => setShowHistory((s) => !s)} />
        </div>
      </section>

      {showHistory ? (
        <section className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3">
          <h3 className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-stone-500">20 quẻ gần nhất</h3>
          {history.length === 0 ? <p className="text-xs text-stone-500">Chưa gieo quẻ nào.</p> : (
            <>
              <ul className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                {history.map((h) => {
                  const r = readCast(h.values);
                  if (!r?.primary) return null;
                  return (
                    <li key={h.at} className="flex gap-3 rounded-xl bg-black/20 px-3 py-2 text-xs">
                      <HexFigure lines={r.primary.lines} moving={r.moving} size="sm" />
                      <div className="min-w-0">
                        <div className="text-stone-500">{new Date(h.at).toLocaleString("vi-VN")}</div>
                        {h.question && <div className="mt-0.5 text-stone-300">“{h.question}”</div>}
                        <div className="mt-0.5 text-stone-200">{r.primary.name}{r.relating ? ` → ${r.relating.name}` : ""}</div>
                        {h.ai && <p className="mt-1 leading-relaxed text-violet-200/90">✨ {h.ai}</p>}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <Button variant="ghost" size="sm" icon={Trash2} className="mt-2" onClick={() => setHistory([])}>Xóa lịch sử</Button>
            </>
          )}
        </section>
      ) : (
        <>
          <div ref={scope} className="relative isolate min-h-[380px] overflow-hidden rounded-3xl border border-white/[0.08] bg-black px-3 pb-14 pt-24">
            <Atmosphere />
            <div className="relative z-10 flex flex-col items-center gap-6 md:flex-row md:items-end md:justify-center md:gap-12">
              <div className="flex flex-col items-center gap-3">
                {cast?.question && <p className="max-w-xs text-center font-serif text-sm italic text-stone-200/90">“{cast.question}”</p>}
                <div ref={trayRef} className="relative h-[120px] w-[250px]">
                  <span aria-hidden="true" className="absolute inset-x-0 bottom-[-14px] mx-auto h-10 w-[230px] rounded-[50%] bg-[radial-gradient(ellipse,rgba(251,191,36,0.16),transparent_70%)]" />
                  <span aria-hidden="true" className="absolute inset-x-0 bottom-[-6px] mx-auto h-6 w-[210px] rounded-[50%] border border-amber-200/15" />
                  {coins ? (
                    coins.map((v, i) => <Coin key={`${cast.at}-${toss}-${i}`} value={v} i={i} reduce={reduce} gathered={gathered} />)
                  ) : (
                    [3, 2, 3].map((v, i) => (
                      <motion.span
                        key={i}
                        initial={false}
                        animate={gathered ? GATHER(i) : { x: COIN_X[i], y: 0, scale: 1, opacity: 0.8 }}
                        transition={gathered ? GATHER_T(i) : { duration: 0.3 }}
                        style={{ transformStyle: "preserve-3d" }}
                        className="absolute bottom-0 left-1/2 -ml-[26px] size-[52px]"
                      >
                        <CoinFace yang={v === 3} />
                      </motion.span>
                    ))
                  )}
                </div>
                {!cast && <p className="text-center font-serif text-sm italic tracking-wide text-stone-300/90">Tĩnh tâm, nghĩ về điều muốn hỏi… rồi gieo quẻ</p>}
              </div>
              <div className="flex flex-col-reverse" aria-label="Quẻ đang dựng">
                {[0, 1, 2, 3, 4, 5].map((i) => <LineRow key={i} n={i + 1} value={cast?.tosses[i].value || 7} show={!!cast && shown > i} />)}
              </div>
            </div>
            {!reduce && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20">
                <DemonArm ref={armRef} />
              </div>
            )}
          </div>

          {result && (
            <motion.div variants={fadeVariants} initial="hidden" animate="show" className="flex flex-col gap-3">
              <div className={`grid gap-3 ${result.relating ? "lg:grid-cols-[1fr_auto_1fr]" : ""}`}>
                <HexCard hex={result.primary} moving={result.moving} label="Quẻ chủ" big />
                {result.relating && <ArrowRight className="hidden size-5 self-center text-stone-500 lg:block" aria-hidden="true" />}
                {result.relating && <HexCard hex={result.relating} label="Quẻ biến" big />}
              </div>
              <p className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-sm text-stone-300">{readingFocus(result)}</p>
              {result.moving.length > 0 && (
                <section className="rounded-2xl border border-red-300/15 bg-red-300/[0.03] p-3">
                  <h3 className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-red-200/70">Hào động</h3>
                  <ul className="space-y-1.5 text-sm text-stone-300">
                    {result.moving.map((n) => <li key={n}><span className="text-red-200">Hào {n}</span> ({LINE_NAMES[values[n - 1]]}): {LINE_POSITION[n - 1]}</li>)}
                  </ul>
                </section>
              )}
              <HexCard hex={result.nuclear} label="Quẻ hỗ (diễn biến bên trong)" />

              <div className="flex flex-wrap justify-center gap-2">
                {exhausted ? (
                  <a href="/pricing" className={buttonClass({ variant: "primary", size: "sm" })}>
                    <Crown className="size-4" aria-hidden="true" /> Hết lượt hôm nay · Hỏi tiếp với VIP
                  </a>
                ) : (
                  <Button size="sm" variant="primary" icon={WandSparkles} busy={ai.status === "loading"} onClick={askAi} data-testid="iching-ai">
                    {ai.status === "done" ? "Luận lại bằng AI" : "Luận quẻ bằng AI"}
                    {limited && <span className="ml-1 tabular-nums opacity-70">· còn {quota.remaining}/{quota.limit}</span>}
                  </Button>
                )}
                <button
                  type="button"
                  aria-pressed={humor}
                  onClick={() => setHumor(!humor)}
                  title="AI chèn từ lóng / meme đang hot của giới trẻ cho bớt căng"
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs transition-colors ${humor ? "border-pink-300/40 bg-pink-300/[0.08] text-pink-100" : "border-white/[0.08] text-stone-400 hover:text-stone-200"}`}
                >
                  <span aria-hidden="true">{humor ? "😆" : "😐"}</span> Pha trò: {humor ? "Bật" : "Tắt"}
                </button>
                <Button size="sm" variant="ghost" icon={RotateCcw} onClick={reset}>Gieo lại</Button>
              </div>
              {ai.status === "loading" && (
                <div role="status" className="rounded-2xl border border-violet-300/20 p-4 text-sm text-violet-200">AI đang luận quẻ…</div>
              )}
              {ai.status === "error" && (
                <div role="alert" className="rounded-2xl border border-blood-500/30 bg-blood-500/[0.06] px-4 py-3 text-sm text-red-200">
                  {ai.error}
                  {ai.code === "quota_exceeded" ? (
                    <a href="/pricing" className={buttonClass({ variant: "ghost", size: "sm", className: "ml-2" })}><Crown className="size-4" aria-hidden="true" /> Xem gói VIP</a>
                  ) : (
                    <Button size="sm" variant="ghost" icon={RotateCcw} className="ml-2" onClick={askAi}>Thử lại</Button>
                  )}
                </div>
              )}
              {ai.status === "done" && ai.data && <IchingAi data={ai.data} />}
            </motion.div>
          )}
        </>
      )}
    </div>
  );
}
