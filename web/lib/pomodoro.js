// Logic Pomodoro thuan (khong DOM): pha, cai dat, thong ke theo ngay, chuoi ngay lien tiep.
// Dem gio bang moc ket thuc (endAt) thay vi dem tick -> khong bi troi khi tab ngu / may cham.

export const PHASES = {
  focus: { label: "Tập trung", short: "Focus" },
  short: { label: "Nghỉ ngắn", short: "Nghỉ" },
  long: { label: "Nghỉ dài", short: "Nghỉ dài" },
};

export const DEFAULTS = Object.freeze({
  focus: 25, short: 5, long: 15, every: 4, autoBreak: true, autoFocus: false, sound: true, notify: false, goal: 8, ambient: "off",
});

export const PRESETS = [
  { id: "classic", label: "25 / 5", focus: 25, short: 5, long: 15 },
  { id: "deep", label: "50 / 10", focus: 50, short: 10, long: 30 },
  { id: "sprint", label: "15 / 3", focus: 15, short: 3, long: 10 },
  { id: "ultradian", label: "90 / 20", focus: 90, short: 20, long: 30 },
];

const clampInt = (v, lo, hi, d) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

/** Chuan hoa cai dat (du lieu localStorage co the hong / cu). */
export function sanitizeSettings(s = {}) {
  const src = s && typeof s === "object" ? s : {};
  return {
    focus: clampInt(src.focus, 1, 180, DEFAULTS.focus),
    short: clampInt(src.short, 1, 60, DEFAULTS.short),
    long: clampInt(src.long, 1, 90, DEFAULTS.long),
    every: clampInt(src.every, 2, 12, DEFAULTS.every),
    goal: clampInt(src.goal, 1, 24, DEFAULTS.goal),
    autoBreak: src.autoBreak === undefined ? DEFAULTS.autoBreak : !!src.autoBreak,
    autoFocus: src.autoFocus === undefined ? DEFAULTS.autoFocus : !!src.autoFocus,
    sound: src.sound === undefined ? DEFAULTS.sound : !!src.sound,
    notify: !!src.notify,
    ambient: ["off", "rain", "waves", "brown"].includes(src.ambient) ? src.ambient : "off",
  };
}

export const phaseMs = (phase, s) => (s[phase] ?? s.focus) * 60_000;

/** Pha ke tiep. `round` = so phien focus da xong trong chu ky hien tai (sau khi tinh phien vua xong). */
export function nextPhase(phase, round, s) {
  if (phase !== "focus") return "focus";
  return round > 0 && round % s.every === 0 ? "long" : "short";
}

export const remainingMs = (endAt, now = Date.now()) => Math.max(0, endAt - now);

export function formatClock(ms) {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Ghi nhan 1 phien focus xong. stats = { [dayKey]: { sessions, minutes } } – tra ban moi, giu toi da 120 ngay. */
export function recordFocus(stats, minutes, date = new Date()) {
  const base = stats && typeof stats === "object" ? stats : {};
  const k = dayKey(date);
  const cur = base[k] || { sessions: 0, minutes: 0 };
  const next = { ...base, [k]: { sessions: cur.sessions + 1, minutes: cur.minutes + Math.max(0, Math.round(minutes)) } };
  const keys = Object.keys(next).sort();
  for (const old of keys.slice(0, Math.max(0, keys.length - 120))) delete next[old];
  return next;
}

/** N ngay gan nhat (cu -> moi): [{ key, label, sessions, minutes }]. */
export function lastDays(stats, n = 7, today = new Date()) {
  const out = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const k = dayKey(d);
    const v = stats?.[k] || { sessions: 0, minutes: 0 };
    out.push({ key: k, label: ["CN", "T2", "T3", "T4", "T5", "T6", "T7"][d.getDay()], ...v });
  }
  return out;
}

/** So ngay lien tiep co it nhat 1 phien (tinh ca hom nay neu co; neu hom nay chua co thi tinh tu hom qua). */
export function streak(stats, today = new Date()) {
  let count = 0;
  let i = stats?.[dayKey(today)]?.sessions ? 0 : 1;
  for (;; i += 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    if (!stats?.[dayKey(d)]?.sessions) break;
    count += 1;
  }
  return count;
}

export function totals(stats) {
  return Object.values(stats || {}).reduce((a, v) => ({ sessions: a.sessions + (v.sessions || 0), minutes: a.minutes + (v.minutes || 0) }), { sessions: 0, minutes: 0 });
}
