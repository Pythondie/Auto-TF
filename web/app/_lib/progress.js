// Tien do xem phim (localStorage, chi tren may nguoi xem): vi tri phat theo tung nguon + tap xem gan nhat theo phim.
//   "media:<khoa>" -> { t, d, at }        vi tri (giay) / thoi luong / thoi diem luu
//   "title:<id>"   -> { linkId, label, at } tap / nguon xem gan nhat cua 1 phim (mo lai -> chon san)
const KEY = "tocvinhuni:progress.v1";
const MAX = 300; // so muc giu lai (cu nhat bi bo)
export const RESUME_MIN_S = 15; // xem it hon 15 giay -> khong can "xem tiep"
export const DONE_TAIL_S = 30; // con < 30 giay la coi nhu xem xong

let memo = null;
function load() {
  if (memo) return memo;
  try {
    memo = JSON.parse(window.localStorage.getItem(KEY) || "{}") || {};
  } catch {
    memo = {};
  }
  return memo;
}
function persist() {
  try {
    const entries = Object.entries(memo);
    if (entries.length > MAX) memo = Object.fromEntries(entries.sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, MAX));
    window.localStorage.setItem(KEY, JSON.stringify(memo));
  } catch { /* het dung luong / che do rieng tu */ }
}

export function readProgress(key) {
  if (typeof window === "undefined" || !key) return null;
  return load()[key] || null;
}

export function saveProgress(key, data) {
  if (typeof window === "undefined" || !key) return;
  load()[key] = { ...data, at: Date.now() };
  persist();
}

export function clearProgress(key) {
  if (typeof window === "undefined" || !key) return;
  if (load()[key]) {
    delete memo[key];
    persist();
  }
}

/** Vi tri nen tiep tuc (giay) hoac 0 - bo qua neu moi xem vai giay / gan het / luong truc tiep. */
export function resumePoint(entry, duration) {
  if (!entry || !Number.isFinite(duration) || duration <= 0) return 0;
  const t = Number(entry.t) || 0;
  return t >= RESUME_MIN_S && t < duration - DONE_TAIL_S ? t : 0;
}
