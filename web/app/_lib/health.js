// Kiem tra suc khoe luong phat NGAY TREN TRINH DUYET (khong qua server), timeout 4 giay / nguon.
//  - HLS (.m3u8 / khong ro duoi): tai manifest, chi doc goi du lieu dau, phai bat dau bang #EXTM3U
//  - File (.mp4/.webm...): <video preload=metadata> an, cho loadedmetadata (khong can CORS)
//  - YouTube / TikTok: trinh nhung chinh thuc -> coi la song
import { parseMedia } from "./media";
import { fetchWithTimeout } from "./iptv";

export const HEALTH_TIMEOUT = 4000;
const TTL = 10 * 60 * 1000;
const cache = new Map(); // url -> { state: "ok" | "dead", reason, at }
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
  const h = cache.get(url);
  return h && Date.now() - h.at < TTL ? h : null;
}

/** Trinh phat bao ket qua thuc te (phat duoc / loi) -> cap nhat ngay cham trang thai. */
export function markHealth(url, state, reason = "") {
  cache.set(url, { state, reason, at: Date.now() });
  emit();
}

/** Loai nguon: "youtube" | "tiktok" | "hls" | "file". Duoi la -> doan HLS (da so luong IPTV). */
export function sourceKind(url) {
  const m = parseMedia(url);
  if (m?.kind === "tiktok-short") return "tiktok";
  return m?.kind || "hls";
}

async function probeHls(url) {
  const res = await fetchWithTimeout(url, HEALTH_TIMEOUT, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const reader = res.body?.getReader();
  let head = "";
  if (reader) {
    const { value } = await reader.read();
    reader.cancel().catch(() => {});
    head = new TextDecoder().decode(value || new Uint8Array()).slice(0, 64);
  } else {
    head = (await res.text()).slice(0, 64);
  }
  if (!head.trimStart().startsWith("#EXTM3U")) throw new Error("không phải luồng HLS");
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
    const timer = setTimeout(() => done(reject, new Error("quá 4 giây")), HEALTH_TIMEOUT);
    v.onloadedmetadata = () => done(resolve);
    v.onerror = () => done(reject, new Error("không tải được"));
    v.src = url;
  });
}

/** Kiem tra 1 nguon. Dung cache 10 phut. */
export async function checkSource(url, { force = false } = {}) {
  const hit = !force && healthOf(url);
  if (hit) return hit;
  const kind = sourceKind(url);
  let result;
  try {
    if (kind === "youtube" || kind === "tiktok") result = { state: "ok" };
    // CSP (connect-src / media-src https:) + mixed content: luong http khong bao gio phat duoc -> loai ngay, khong ton request
    else if (url.startsWith("http:")) throw new Error("luồng http không an toàn – bị chặn");
    else if (kind === "file") await probeFile(url);
    else await probeHls(url);
    result ??= { state: "ok", reason: "" };
  } catch (err) {
    result = { state: "dead", reason: err.name === "AbortError" ? "quá 4 giây" : err.message || "lỗi mạng / CORS" };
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
  return { state: "dead", index: -1 };
}

/** Trang thai tong hop tu cache (khong goi mang): "ok" | "dead" | "unknown". */
export function sourcesHealth(sources) {
  let unknown = false;
  for (const s of sources) {
    const h = healthOf(s);
    if (h?.state === "ok") return "ok";
    if (!h) unknown = true;
  }
  return unknown ? "unknown" : "dead";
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
