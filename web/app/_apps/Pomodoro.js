"use client";

// Che do hoc Pomodoro: dong ho 25/5/15 (tuy chinh), danh sach viec, muc tieu ngay, thong ke 7 ngay + chuoi ngay,
// am bao (WebAudio), thong bao he thong, am thanh nen (mua / song / brown noise) va che do toan man hinh.
// Trang thai luu localStorage theo moc ket thuc (endAt) -> dong cua so / tai lai trang van dem dung.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Bell, BellOff, Brain, Check, Coffee, Flame, Maximize2, Minimize2, Pause, Play, Plus, RotateCcw, Settings2, SkipForward,
  Target, Trash2, Volume2, VolumeX,
} from "lucide-react";
import {
  PHASES, PRESETS, dayKey, formatClock, lastDays, nextPhase, phaseMs, recordFocus, remainingMs, sanitizeSettings, streak, totals,
} from "@/lib/pomodoro";
import { readStore, useStoredState, writeStore } from "../_lib/storage";
import { toast } from "../_ui/toast";
import Button from "../_ui/Button";
import GlassThumb from "../_components/glass/GlassThumb";

const TIMER_KEY = "pomodoro.timer";
const IDLE = { phase: "focus", running: false, endAt: 0, left: null, round: 0 };
const PHASE_TONE = {
  focus: { ring: "var(--color-accent-400, #f59e0b)", text: "text-accent-200", icon: Brain },
  short: { ring: "var(--color-emerald-400, #34d399)", text: "text-emerald-200", icon: Coffee },
  long: { ring: "var(--color-sky-400, #38bdf8)", text: "text-sky-200", icon: Coffee },
};
const AMBIENTS = [
  { id: "off", label: "Tắt" },
  { id: "rain", label: "Mưa" },
  { id: "waves", label: "Sóng" },
  { id: "brown", label: "Ồn nâu" },
];

// ------------------------------------------------------------------ am thanh (WebAudio, khong tai file)
let sharedCtx = null;
function audioCtx() {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  sharedCtx ??= new AC();
  if (sharedCtx.state === "suspended") sharedCtx.resume().catch(() => {});
  return sharedCtx;
}

function chime(kind = "end") {
  const ctx = audioCtx();
  if (!ctx) return;
  const notes = kind === "end" ? [660, 880, 1320] : [523, 659];
  notes.forEach((f, i) => {
    const t = ctx.currentTime + i * 0.18;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 1);
  });
}

function noiseBuffer(ctx, kind) {
  const len = ctx.sampleRate * 4;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i += 1) {
    const w = Math.random() * 2 - 1;
    if (kind === "white") d[i] = w * 0.5;
    else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } // brown
  }
  return buf;
}

/** Am thanh nen lap vo han khi `playing`; dung ngay khi tat / doi kieu / unmount. */
function useAmbient(kind, playing) {
  useEffect(() => {
    if (!playing || kind === "off") return undefined;
    const ctx = audioCtx();
    if (!ctx) return undefined;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, kind === "brown" ? "brown" : "white");
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const nodes = [src, filter, gain];
    if (kind === "rain") { filter.type = "highpass"; filter.frequency.value = 900; gain.gain.value = 0.12; }
    else if (kind === "brown") { filter.type = "lowpass"; filter.frequency.value = 800; gain.gain.value = 0.35; }
    else {
      filter.type = "lowpass"; filter.frequency.value = 600; gain.gain.value = 0.18;
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = 0.12; depth.gain.value = 0.14;
      lfo.connect(depth).connect(gain.gain);
      lfo.start();
      nodes.push(lfo, depth);
    }
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    const target = kind === "rain" ? 0.12 : kind === "brown" ? 0.35 : 0.18;
    gain.gain.exponentialRampToValueAtTime(target, ctx.currentTime + 1.2);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
    return () => {
      try {
        gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.15);
        setTimeout(() => nodes.forEach((n) => { try { n.stop?.(); n.disconnect(); } catch { /* da dung */ } }), 500);
      } catch { /* ctx da dong */ }
    };
  }, [kind, playing]);
}

function notify(title, body) {
  try {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    const n = new Notification(title, { body, icon: "/icons/icon-192.png", tag: "pomodoro" });
    n.onclick = () => { window.focus(); n.close(); };
  } catch { /* trinh duyet chan */ }
}

// ------------------------------------------------------------------ dong ho
function useTimer(settings, onComplete) {
  const [timer, setTimerState] = useState(IDLE);
  const [now, setNow] = useState(() => Date.now());
  const timerRef = useRef(IDLE);
  const doneRef = useRef(0); // endAt da xu ly -> khong ghi nhan 2 lan

  const setTimer = useCallback((next) => {
    const v = typeof next === "function" ? next(timerRef.current) : next;
    timerRef.current = v;
    writeStore(TIMER_KEY, v);
    setTimerState(v);
  }, []);

  useEffect(() => {
    const saved = readStore(TIMER_KEY, null);
    if (saved && typeof saved === "object" && PHASES[saved.phase]) {
      timerRef.current = { ...IDLE, ...saved };
      setTimerState(timerRef.current);
    }
  }, []);

  useEffect(() => {
    if (!timer.running) return undefined;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [timer.running]);

  const total = phaseMs(timer.phase, settings);
  const left = timer.running ? remainingMs(timer.endAt, now) : (timer.left ?? total);

  useEffect(() => {
    if (!timer.running || left > 0 || doneRef.current === timer.endAt) return;
    doneRef.current = timer.endAt;
    onComplete(timer);
  }, [timer, left, onComplete]);

  return { timer, setTimer, left, total };
}

function Ring({ progress, color, size = 240, stroke = 10, children }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - progress)}
          style={{ transition: "stroke-dashoffset 0.3s linear, stroke 0.4s", filter: `drop-shadow(0 0 8px ${color})` }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

function Toggle({ on, onChange, label, icon: Icon, offIcon: OffIcon }) {
  const I = on ? Icon : OffIcon || Icon;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors ${on ? "border-accent-400/40 bg-accent-400/[0.08] text-accent-200" : "border-white/[0.08] text-stone-400 hover:text-stone-200"}`}
    >
      <I className="size-3.5" aria-hidden="true" /> {label}
    </button>
  );
}

function NumField({ label, value, onChange, min, max }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-stone-400">
      {label}
      <input
        type="number" min={min} max={max} value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full rounded-xl border border-white/[0.08] bg-black/30 px-2 text-sm text-stone-100 focus:border-accent-400/50 focus:outline-none"
      />
    </label>
  );
}

// ------------------------------------------------------------------ ung dung
export default function Pomodoro({ mini, active }) {
  const [rawSettings, setRawSettings] = useStoredState("pomodoro.settings", {});
  const settings = useMemo(() => sanitizeSettings(rawSettings), [rawSettings]);
  const patchSettings = (p) => setRawSettings((s) => sanitizeSettings({ ...(s || {}), ...p }));
  const [stats, setStats] = useStoredState("pomodoro.stats", {});
  const [tasks, setTasks] = useStoredState("pomodoro.tasks", []);
  const [activeTask, setActiveTask] = useStoredState("pomodoro.activeTask", null);
  const [draft, setDraft] = useState("");
  const [est, setEst] = useState(1);
  const [showSettings, setShowSettings] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const rootRef = useRef(null);
  const taskList = Array.isArray(tasks) ? tasks : [];

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const activeRef = useRef(activeTask);
  activeRef.current = activeTask;

  // useTimer can onComplete on dinh -> doc settings/task qua ref
  const timerApi = useRef(null);
  const onComplete = useCallback((t) => {
    const s = settingsRef.current;
    let round = t.round;
    if (t.phase === "focus") {
      round += 1;
      setStats((st) => recordFocus(st, s.focus));
      const tid = activeRef.current;
      if (tid) setTasks((list) => (Array.isArray(list) ? list : []).map((x) => (x.id === tid ? { ...x, spent: (x.spent || 0) + 1 } : x)));
    }
    const next = nextPhase(t.phase, round, s);
    if (next === "focus" && t.phase === "long") round = 0;
    const auto = next === "focus" ? s.autoFocus : s.autoBreak;
    if (s.sound) chime("end");
    const msg = t.phase === "focus" ? `Xong 1 phiên! Giờ là ${PHASES[next].label.toLowerCase()} ${s[next]} phút.` : `Hết giờ nghỉ – quay lại tập trung ${s.focus} phút nhé.`;
    if (s.notify) notify(t.phase === "focus" ? "🍅 Hoàn thành phiên tập trung" : "⏰ Hết giờ nghỉ", msg);
    toast.success(t.phase === "focus" ? "Hoàn thành phiên tập trung" : "Hết giờ nghỉ", { description: msg });
    timerApi.current?.setTimer({
      phase: next, round, running: auto, endAt: auto ? Date.now() + phaseMs(next, s) : 0, left: auto ? null : phaseMs(next, s),
    });
  }, [setStats, setTasks]);

  const { timer, setTimer, left, total } = useTimer(settings, onComplete);
  timerApi.current = { setTimer };

  useAmbient(settings.ambient, timer.running && timer.phase === "focus");

  // Tieu de tab hien dong ho khi dang chay
  useEffect(() => {
    if (!timer.running) return undefined;
    const prev = document.title;
    document.title = `${formatClock(left)} · ${PHASES[timer.phase].label}`;
    return () => { document.title = prev; };
  }, [timer.running, timer.phase, left]);

  useEffect(() => {
    const onFs = () => setFullscreen(document.fullscreenElement === rootRef.current && !!rootRef.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const start = () => {
    audioCtx(); // mo khoa am thanh trong cu cham nguoi dung
    setTimer((t) => ({ ...t, running: true, endAt: Date.now() + (t.left ?? phaseMs(t.phase, settings)), left: null }));
  };
  const pause = () => setTimer((t) => ({ ...t, running: false, left: remainingMs(t.endAt), endAt: 0 }));
  const reset = () => setTimer((t) => ({ ...t, running: false, endAt: 0, left: null }));
  const skip = () => {
    setTimer((t) => {
      const next = t.phase === "focus" ? nextPhase("focus", t.round + 1, settings) : "focus";
      return { phase: next, round: t.phase === "long" ? 0 : t.round, running: false, endAt: 0, left: null };
    });
  };
  const choosePhase = (phase) => setTimer((t) => ({ ...t, phase, running: false, endAt: 0, left: null }));
  const toggleFs = () => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else rootRef.current?.requestFullscreen?.().catch(() => toast.warn("Trình duyệt không cho phép toàn màn hình"));
  };
  const setNotify = async (on) => {
    if (!on) return patchSettings({ notify: false });
    if (typeof Notification === "undefined") return toast.warn("Trình duyệt không hỗ trợ thông báo");
    const perm = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
    if (perm !== "granted") return toast.warn("Bạn đã chặn thông báo", { description: "Bật lại trong cài đặt trang của trình duyệt." });
    patchSettings({ notify: true });
    return undefined;
  };

  const addTask = (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const id = `t${Date.now().toString(36)}`;
    setTasks([...taskList, { id, text: text.slice(0, 120), est: Math.max(1, Math.min(12, Number(est) || 1)), spent: 0, done: false }]);
    if (!activeTask) setActiveTask(id);
    setDraft("");
    setEst(1);
  };
  const toggleDone = (id) => setTasks(taskList.map((x) => (x.id === id ? { ...x, done: !x.done } : x)));
  const removeTask = (id) => { setTasks(taskList.filter((x) => x.id !== id)); if (activeTask === id) setActiveTask(null); };

  // Space: bat / dung khi cua so dang duoc chon (khong go trong o nhap / khong dang o nut khac)
  const toggleRef = useRef(null);
  toggleRef.current = () => (timer.running ? pause() : start());
  useEffect(() => {
    if (!active && !fullscreen) return undefined;
    const onKey = (e) => {
      if (e.code !== "Space" || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t?.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(t?.tagName || "")) return;
      if (t !== document.body && !rootRef.current?.contains(t)) return;
      e.preventDefault();
      toggleRef.current?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, fullscreen]);

  const tone = PHASE_TONE[timer.phase];
  const progress = total ? Math.min(1, Math.max(0, 1 - left / total)) : 0;
  const today = stats?.[dayKey()] || { sessions: 0, minutes: 0 };
  const week = lastDays(stats, 7);
  const maxMin = Math.max(30, ...week.map((d) => d.minutes));
  const all = totals(stats);
  const chain = streak(stats);
  const current = taskList.find((x) => x.id === activeTask);
  const PhaseIcon = tone.icon;

  const controls = (
    <div className="flex items-center justify-center gap-2">
      <Button variant="ghost" size="sm" icon={RotateCcw} aria-label="Đặt lại" onClick={reset} />
      {timer.running ? (
        <Button variant="secondary" icon={Pause} onClick={pause} className="min-w-[120px]" data-testid="pomo-pause">Tạm dừng</Button>
      ) : (
        <Button variant="primary" icon={Play} onClick={start} className="min-w-[120px]" data-testid="pomo-start">{left < total ? "Tiếp tục" : "Bắt đầu"}</Button>
      )}
      <Button variant="ghost" size="sm" icon={SkipForward} aria-label="Bỏ qua pha này" onClick={skip} />
    </div>
  );

  if (mini) {
    return (
      <div className="flex items-center gap-3 p-3">
        <Ring progress={progress} color={tone.ring} size={72} stroke={6}>
          <PhaseIcon className={`size-5 ${tone.text}`} aria-hidden="true" />
        </Ring>
        <div className="min-w-0 flex-1">
          <div className={`font-mono text-3xl tabular-nums ${tone.text}`}>{formatClock(left)}</div>
          <div className="truncate text-xs text-stone-500">{PHASES[timer.phase].label}{current ? ` · ${current.text}` : ""}</div>
        </div>
        <Button variant={timer.running ? "secondary" : "primary"} size="sm" icon={timer.running ? Pause : Play} aria-label={timer.running ? "Tạm dừng" : "Bắt đầu"} onClick={timer.running ? pause : start} />
      </div>
    );
  }

  return (
    <div ref={rootRef} className={`flex h-full flex-col overflow-y-auto outline-none ${fullscreen ? "bg-black/95" : ""}`}>
      <div className={`grid flex-1 gap-3 p-3 ${fullscreen ? "place-items-center" : "md:grid-cols-[1fr_300px]"}`}>
        {/* ---- dong ho ---- */}
        <section className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
          <div role="radiogroup" aria-label="Pha" className="lg-seg inline-flex rounded-full border border-white/[0.07] bg-black/30 p-0.5">
            <GlassThumb />
            {Object.entries(PHASES).map(([id, ph]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={timer.phase === id}
                onClick={() => choosePhase(id)}
                className={`rounded-full px-3 py-1 text-xs transition-colors ${timer.phase === id ? "bg-white/[0.1] text-stone-100" : "text-stone-500 hover:text-stone-200"}`}
              >
                {ph.label}
              </button>
            ))}
          </div>
          <Ring progress={progress} color={tone.ring} size={fullscreen ? 340 : 240}>
            <div className="text-center">
              <motion.div key={timer.phase} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={`font-mono tabular-nums ${tone.text} ${fullscreen ? "text-7xl" : "text-5xl"}`} aria-live="off">
                {formatClock(left)}
              </motion.div>
              <div className="mt-1 flex items-center justify-center gap-1 text-xs text-stone-400">
                <PhaseIcon className="size-3.5" aria-hidden="true" /> {PHASES[timer.phase].label} · phiên {Math.min(timer.round + (timer.phase === "focus" ? 1 : 0), settings.every) || 1}/{settings.every}
              </div>
            </div>
          </Ring>
          <div className="flex gap-1" aria-label={`Đã xong ${timer.round}/${settings.every} phiên trong chu kỳ`}>
            {Array.from({ length: settings.every }, (_, i) => (
              <span key={i} className={`size-2 rounded-full ${i < timer.round ? "bg-accent-400" : "bg-white/10"}`} />
            ))}
          </div>
          {current && <p className="max-w-[320px] truncate text-sm text-stone-300">Đang làm: <b className="font-medium text-stone-100">{current.text}</b></p>}
          {controls}
          <div className="flex flex-wrap justify-center gap-1.5">
            <Toggle on={settings.sound} onChange={(v) => patchSettings({ sound: v })} label="Âm báo" icon={Volume2} offIcon={VolumeX} />
            <Toggle on={settings.notify} onChange={setNotify} label="Thông báo" icon={Bell} offIcon={BellOff} />
            <Toggle on={showSettings} onChange={setShowSettings} label="Cài đặt" icon={Settings2} />
            <Toggle on={fullscreen} onChange={toggleFs} label={fullscreen ? "Thoát" : "Toàn màn hình"} icon={fullscreen ? Minimize2 : Maximize2} />
          </div>
          <div className="flex items-center gap-2 text-xs text-stone-500">
            <span>Âm nền khi tập trung:</span>
            <div role="radiogroup" aria-label="Âm nền" className="lg-seg inline-flex rounded-full border border-white/[0.07] bg-black/30 p-0.5">
              <GlassThumb />
              {AMBIENTS.map((a) => (
                <button key={a.id} type="button" role="radio" aria-checked={settings.ambient === a.id} onClick={() => patchSettings({ ambient: a.id })}
                  className={`rounded-full px-2.5 py-0.5 transition-colors ${settings.ambient === a.id ? "bg-white/[0.1] text-stone-100" : "hover:text-stone-200"}`}>
                  {a.label}
                </button>
              ))}
            </div>
          </div>
          {showSettings && (
            <div className="w-full max-w-md rounded-xl border border-white/[0.07] bg-black/20 p-3">
              <div className="mb-2 flex flex-wrap gap-1.5">
                {PRESETS.map((p) => (
                  <button key={p.id} type="button" onClick={() => patchSettings(p)}
                    className={`rounded-full border px-2.5 py-0.5 text-xs ${settings.focus === p.focus && settings.short === p.short ? "border-accent-400/40 text-accent-200" : "border-white/[0.08] text-stone-400 hover:text-stone-200"}`}>
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                <NumField label="Tập trung" value={settings.focus} min={1} max={180} onChange={(v) => patchSettings({ focus: v })} />
                <NumField label="Nghỉ ngắn" value={settings.short} min={1} max={60} onChange={(v) => patchSettings({ short: v })} />
                <NumField label="Nghỉ dài" value={settings.long} min={1} max={90} onChange={(v) => patchSettings({ long: v })} />
                <NumField label="Nghỉ dài sau" value={settings.every} min={2} max={12} onChange={(v) => patchSettings({ every: v })} />
                <NumField label="Mục tiêu/ngày" value={settings.goal} min={1} max={24} onChange={(v) => patchSettings({ goal: v })} />
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Toggle on={settings.autoBreak} onChange={(v) => patchSettings({ autoBreak: v })} label="Tự vào giờ nghỉ" icon={Coffee} />
                <Toggle on={settings.autoFocus} onChange={(v) => patchSettings({ autoFocus: v })} label="Tự vào phiên mới" icon={Brain} />
              </div>
            </div>
          )}
        </section>

        {/* ---- viec + thong ke ---- */}
        {!fullscreen && (
          <aside className="flex flex-col gap-3">
            <section className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] text-stone-500">Hôm nay</h3>
                <span className="inline-flex items-center gap-1 text-xs text-amber-300" title="Chuỗi ngày học liên tiếp"><Flame className="size-3.5" aria-hidden="true" /> {chain} ngày</span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-display text-3xl text-stone-100">{today.sessions}</span>
                <span className="text-sm text-stone-500">/ {settings.goal} phiên · {today.minutes} phút</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.06]" role="progressbar" aria-label="Mục tiêu hôm nay" aria-valuemin={0} aria-valuemax={settings.goal} aria-valuenow={today.sessions}>
                <div className="h-full rounded-full bg-accent-400 transition-[width]" style={{ width: `${Math.min(100, (today.sessions / settings.goal) * 100)}%` }} />
              </div>
              <div className="mt-3 flex h-20 items-end gap-1.5" aria-label="Số phút tập trung 7 ngày gần nhất">
                {week.map((d) => (
                  <div key={d.key} className="flex flex-1 flex-col items-center gap-1" title={`${d.key}: ${d.minutes} phút, ${d.sessions} phiên`}>
                    <div className="w-full rounded-t bg-accent-400/70" style={{ height: `${Math.max(2, (d.minutes / maxMin) * 60)}px` }} />
                    <span className="text-[10px] text-stone-500">{d.label}</span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-stone-500">Tổng cộng: {all.sessions} phiên · {Math.round(all.minutes / 6) / 10} giờ</p>
            </section>

            <section className="flex min-h-0 flex-1 flex-col rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3">
              <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-stone-500"><Target className="size-3.5" aria-hidden="true" /> Việc cần làm</h3>
              <form onSubmit={addTask} className="flex gap-1.5">
                <label className="sr-only" htmlFor="pomo-task">Việc mới</label>
                <input id="pomo-task" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={120} placeholder="VD: Ôn chương 3 Toán"
                  className="h-9 min-w-0 flex-1 rounded-xl border border-white/[0.08] bg-black/30 px-3 text-sm text-stone-100 placeholder:text-stone-600 focus:border-accent-400/50 focus:outline-none" />
                <label className="sr-only" htmlFor="pomo-est">Số phiên dự kiến</label>
                <input id="pomo-est" type="number" min={1} max={12} value={est} onChange={(e) => setEst(e.target.value)} title="Số phiên dự kiến"
                  className="h-9 w-12 rounded-xl border border-white/[0.08] bg-black/30 px-2 text-sm text-stone-100 focus:outline-none" />
                <Button type="submit" variant="secondary" size="sm" icon={Plus} aria-label="Thêm việc" />
              </form>
              {taskList.length === 0 ? (
                <p className="mt-3 text-xs text-stone-500">Thêm việc rồi chọn việc đang làm – mỗi phiên tập trung xong sẽ được cộng vào việc đó.</p>
              ) : (
                <ul className="mt-2 space-y-1 overflow-y-auto">
                  {taskList.map((x) => (
                    <li key={x.id} className={`group flex items-center gap-2 rounded-xl px-2 py-1.5 ${activeTask === x.id ? "bg-accent-400/[0.08] ring-1 ring-accent-400/25" : "hover:bg-white/[0.03]"}`}>
                      <button type="button" onClick={() => toggleDone(x.id)} aria-label={x.done ? "Bỏ đánh dấu xong" : "Đánh dấu xong"}
                        className={`grid size-5 shrink-0 place-items-center rounded-full border ${x.done ? "border-emerald-400/60 bg-emerald-400/20 text-emerald-200" : "border-white/20 text-transparent hover:text-stone-500"}`}>
                        <Check className="size-3" aria-hidden="true" />
                      </button>
                      <button type="button" onClick={() => setActiveTask(x.id)} className={`min-w-0 flex-1 truncate text-left text-sm ${x.done ? "text-stone-500 line-through" : "text-stone-200"}`} title="Chọn làm việc đang làm">
                        {x.text}
                      </button>
                      <span className={`shrink-0 font-mono text-[11px] ${x.spent >= x.est ? "text-emerald-300" : "text-stone-500"}`}>{x.spent || 0}/{x.est}</span>
                      <button type="button" onClick={() => removeTask(x.id)} aria-label={`Xóa ${x.text}`} className="shrink-0 text-stone-600 opacity-60 hover:text-red-300 group-hover:opacity-100">
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {taskList.some((x) => x.done) && (
                <button type="button" onClick={() => setTasks(taskList.filter((x) => !x.done))} className="mt-2 self-start text-[11px] text-stone-500 hover:text-stone-300">Xóa các việc đã xong</button>
              )}
            </section>
          </aside>
        )}
      </div>
    </div>
  );
}
