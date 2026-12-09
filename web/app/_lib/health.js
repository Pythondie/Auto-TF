// Kiem tra suc khoe luong phat - uu tien NGAY TREN TRINH DUYET, timeout 4 giay / nguon.
//  - HLS (.m3u8 / khong ro duoi): tai manifest, chi doc goi du lieu dau, phai bat dau bang #EXTM3U
//  - File (.mp4/.webm...): <video preload=metadata> an, cho loadedmetadata (khong can CORS)
//  - YouTube / TikTok: trinh nhung chinh thuc -> coi la song
// Trang thai: "ok" | "dead" (CHI khi HTTP 404/410 - kenh da go) | "warn" (loi khac: 403/5xx/het gio/CORS - VAN hien).
// Trinh duyet khong doc duoc ma trang thai (CORS / mang chan) -> hoi /api/tv/health (server HEAD, cache 6 gio),
// gom lo toi da 24 URL, toi da 4 lan / phut (middleware cho 5) - het luot thi giu "warn".
import { parseMedia } from "./media";
import { fetchWithTimeout } from "./iptv";
import { api } from "./api";
import { urlHash } from "@/lib/tv/hash";

export const HEALTH_TIMEOUT = 4000;
const TTL = 3 * 60 * 60 * 1000; // nho ket qua 3 gio tren may (server nho 6 gio)
const PERSIST_KEY = "tocvinhuni:health.v2";
const PERSIST_MAX = 4000;
const cache = new Map(); // url -> { state: "ok" | "dead", reason, at }
let restored = false;
const STATE_CODE = { dead: 0, ok: 1, warn: 2 };
const CODE_STATE = ["dead", "ok", "warn"];
let saveTimer = null;

// Nho ket qua 6 gio qua localStorage: mo lai trang khong phai kiem tra lai hang nghin luong
function restore() {
  if (restored || typeof window === "undefined") return;
  restored = true;
  try {
    const now = Date.now();
    for (const [url, code, at] of JSON.parse(window.localStorage.getItem(PERSIST_KEY) || "[]")) {
      const state = CODE_STATE[code];
      if (state && now - at < TTL && !cache.has(url)) cache.set(url, { state, reason: state === "ok" ? "" : "đã lỗi gần đây", at });
    }
  } catch { /* du lieu hong -> bo qua */ }
}
function persistSoon() {
  if (typeof window === "undefined") return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const now = Date.now();
      const rows = [...cache.entries()].filter(([, h]) => now - h.at < TTL).slice(-PERSIST_MAX)
        .map(([url, h]) => [url, STATE_CODE[h.state] ?? 2, h.at]);
      window.localStorage.setItem(PERSIST_KEY, JSON.stringify(rows));
    } catch { /* het dung luong */ }
  }, 1500);
}
const listeners = new Set();
let version = 0;

export function subscribeHealth(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
/** Doi moi lan co ket qua moi (dung cho useSyncExternalStore). */
export const healthVersion = () => version;
function emit() {
  version += 1;
  listeners.forEach((fn) => fn());
}

export function healthOf(url) {
  restore();
  const h = cache.get(url);
  return h && Date.now() - h.at < TTL ? h : null;
}

/** Trinh phat bao ket qua thuc te (phat duoc / loi) -> cap nhat ngay cham trang thai. */
export function markHealth(url, state, reason = "") {
  cache.delete(url); // dua xuong cuoi (moi nhat) de cat bot dung thu tu
  cache.set(url, { state, reason, at: Date.now() });
  persistSoon();
  emit();
}

/** Loai nguon: "youtube" | "tiktok" | "hls" | "file". Duoi la -> doan HLS (da so luong IPTV). */
export function sourceKind(url) {
  const m = parseMedia(url);
  if (m?.kind === "tiktok-short") return "tiktok";
  return m?.kind || "hls";
}

/** Loi kem trang thai: 404/410 -> "dead", con lai -> "warn". `opaque` = trinh duyet khong doc duoc ma (CORS / mang). */
class ProbeError extends Error {
  constructor(message, { status = 0, opaque = false } = {}) {
    super(message);
    this.status = status;
    this.opaque = opaque;
  }
}
export const isGone = (status) => status === 404 || status === 410;

async function probeHls(url) {
  let res;
  try {
    res = await fetchWithTimeout(url, HEALTH_TIMEOUT, { cache: "no-store" });
  } catch (err) {
    if (err?.name === "AbortError") throw new ProbeError("nguồn phản hồi quá chậm");
    throw new ProbeError("trình duyệt không kiểm tra được", { opaque: true });
  }
  if (!res.ok) throw new ProbeError(isGone(res.status) ? "kênh đã ngừng phát" : "nguồn đang bận", { status: res.status });
  const reader = res.body?.getReader();
  let head = "";
  if (reader) {
    const { value } = await reader.read();
    reader.cancel().catch(() => {});
    head = new TextDecoder().decode(value || new Uint8Array()).slice(0, 64);
  } else {
    head = (await res.text()).slice(0, 64);
  }
  if (!head.trimStart().startsWith("#EXTM3U")) throw new ProbeError("định dạng luồng không hỗ trợ");
}

function probeFile(url) {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    const done = (fn, arg) => {
      clearTimeout(timer);
      v.removeAttribute("src");
      v.load();
      fn(arg);
    };
    const timer = setTimeout(() => done(reject, new ProbeError("nguồn phản hồi quá chậm")), HEALTH_TIMEOUT);
    v.onloadedmetadata = () => done(resolve);
    v.onerror = () => done(reject, new ProbeError("trình duyệt không kiểm tra được", { opaque: true }));
    v.src = url;
  });
}

// ---- hoi server cho URL trinh duyet khong tu kiem duoc (gom lo, gioi han luot / phut)
const SERVER_BATCH = 24;
const SERVER_PER_MIN = 4;
const serverCalls = [];
let serverQueue = []; // [{ url, resolve }]
let serverTimer = null;

function serverBudget() {
  const now = Date.now();
  while (serverCalls.length && now - serverCalls[0] > 60_000) serverCalls.shift();
  return serverCalls.length < SERVER_PER_MIN;
}

async function flushServer() {
  serverTimer = null;
  const batch = serverQueue.splice(0, SERVER_BATCH);
  if (!batch.length) return;
  if (serverQueue.length) serverTimer = setTimeout(flushServer, 400);
  if (!serverBudget()) { batch.forEach((b) => b.resolve("unknown")); return; }
  serverCalls.push(Date.now());
  try {
    const { results = {} } = await api("/api/tv/health", { method: "POST", body: JSON.stringify({ urls: batch.map((b) => b.url) }) });
    batch.forEach((b) => b.resolve(results[urlHash(b.url)] || "unknown"));
  } catch {
    batch.forEach((b) => b.resolve("unknown"));
  }
}

function serverCheck(url) {
  if (typeof window === "undefined" || !serverBudget()) return Promise.resolve("unknown");
  return new Promise((resolve) => {
    serverQueue.push({ url, resolve });
    if (!serverTimer) serverTimer = setTimeout(flushServer, 400);
  });
}

/** Kiem tra 1 nguon. Dung cache 3 gio. */
export async function checkSource(url, { force = false } = {}) {
  const hit = !force && healthOf(url);
  if (hit) return hit;
  const kind = sourceKind(url);
  let result;
  try {
    if (kind === "youtube" || kind === "tiktok") result = { state: "ok" };
    // CSP + mixed content: luong http khong phat duoc o day -> "warn" ngay, khong ton request (khong ket luan kenh da go)
    else if (url.startsWith("http:")) throw new ProbeError("luồng không bảo mật – trình duyệt chặn");
    else if (kind === "file") await probeFile(url);
    else await probeHls(url);
    result ??= { state: "ok", reason: "" };
  } catch (err) {
    if (err?.opaque) {
      const verdict = await serverCheck(url);
      result = verdict === "ok" ? { state: "ok", reason: "" } : { state: verdict === "dead" ? "dead" : "warn", reason: verdict === "dead" ? "kênh đã ngừng phát" : "chưa chắc phát được" };
    } else {
      result = { state: isGone(err?.status) ? "dead" : "warn", reason: err?.message || "nguồn đang gặp sự cố" };
    }
  }
  markHealth(url, result.state, result.reason);
  return healthOf(url);
}

/** Kenh nhieu nguon: song neu CO IT NHAT 1 nguon song (thu lan luot, dung o nguon song dau tien). */
export async function checkSources(sources, opts) {
  for (let i = 0; i < sources.length; i += 1) {
    const h = await checkSource(sources[i], opts);
    if (h?.state === "ok") return { state: "ok", index: i };
  }
  return { state: sourcesHealth(sources), index: -1 };
}

/**
 * Trang thai tong hop tu cache (khong goi mang): "ok" | "dead" | "warn" | "unknown".
 * "dead" CHI khi MOI nguon deu da xac nhan 404/410; con nguon chua kiem -> "unknown"; con lai loi khac -> "warn".
 */
export function sourcesHealth(sources) {
  let unknown = false;
  let warn = false;
  for (const s of sources) {
    const h = healthOf(s);
    if (h?.state === "ok") return "ok";
    if (!h) unknown = true;
    else if (h.state === "warn") warn = true;
  }
  return unknown ? "unknown" : warn ? "warn" : "dead";
}

/** Chay cac tac vu voi gioi han dong thoi (khong ban 100 request cung luc). */
export async function pool(items, limit, fn, signal) {
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length && !signal?.aborted) {
      const item = items[i];
      i += 1;
      await fn(item);
    }
  });
  await Promise.all(workers);
}
