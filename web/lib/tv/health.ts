// Kiem tra song cua luong kenh TV - CHI doc ma trang thai HTTP, khong doc / luu noi dung luong.
// Header giong trinh duyet that: UA trinh duyet + Referer = trang cua minh (nhieu CDN tra 403 khi thieu Referer).
// Phan loai: 2xx/3xx = "ok"; CHI 404/410 = "dead"; 403/429/5xx/het gio/loi mang = "unknown" (KHONG an khoi danh sach).
// HEAD truoc; 405/501 -> GET Range 0-1024. Song song toi da HEALTH_CONCURRENCY, timeout 4 giay / URL.
// safeTarget(): chi https, cong 443, ten mien cong khai (khong IP, khong localhost / mang noi bo) -> khong thanh may quet SSRF.
import { urlHash } from "./hash";

export type Health = "ok" | "dead" | "unknown";

export const HEALTH_TTL = 6 * 3600; // cache server 6 gio / URL
export const HEALTH_TIMEOUT_MS = 4000;
export const HEALTH_CONCURRENCY = 4; // spec: 2-6 song song
export const HEALTH_MAX_URLS = 24; // toi da / request
export const HEALTH_REFERER = "https://diejj.vercel.app/";
export const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export function classify(status: number): Health {
  if (status === 404 || status === 410) return "dead";
  if (status >= 200 && status < 400) return "ok";
  return "unknown";
}

const PRIVATE_HOST = /^(localhost|.*\.local|.*\.localhost|.*\.internal|.*\.lan|.*\.home\.arpa|metadata\.google\.internal)$/i;
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

/** URL https cong khai hop le de kiem tra -> chuoi URL chuan hoa; nguoc lai null. */
export function safeTarget(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 2048) return null;
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  if (u.port && u.port !== "443") return null;
  const host = u.hostname;
  if (!host.includes(".") || host.startsWith("[") || IPV4.test(host) || PRIVATE_HOST.test(host)) return null;
  u.hash = "";
  return u.href;
}

export interface ProbeOptions {
  referer?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

async function request(url: string, method: "HEAD" | "GET", o: Required<ProbeOptions>): Promise<number | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), o.timeoutMs);
  try {
    const headers: Record<string, string> = { "User-Agent": BROWSER_UA, Referer: o.referer, Accept: "*/*" };
    if (method === "GET") headers.Range = "bytes=0-1024";
    // redirect "manual": khong theo chuyen huong (co the tro vao mang noi bo) - 3xx da la "ok"
    const res = await o.fetchImpl(url, { method, headers, signal: ctrl.signal, cache: "no-store", redirect: "manual" });
    if (method === "GET") await res.body?.cancel().catch(() => {});
    return res.status;
  } catch {
    return null; // het gio / loi mang -> unknown
  } finally {
    clearTimeout(timer);
  }
}

/** 1 URL -> ok / dead / unknown. */
export async function probe(url: string, opts: ProbeOptions = {}): Promise<Health> {
  const o: Required<ProbeOptions> = { referer: HEALTH_REFERER, timeoutMs: HEALTH_TIMEOUT_MS, fetchImpl: fetch, ...opts };
  let status = await request(url, "HEAD", o);
  if (status === 405 || status === 501) status = await request(url, "GET", o);
  return status === null ? "unknown" : classify(status);
}

/** Chay fn tren items, toi da `limit` cai cung luc, giu thu tu ket qua. */
export async function pool<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export interface CheckOptions {
  /** Mac dinh: probe truc tiep. Route truyen ban co cache 6 gio. */
  probeFn?: (url: string) => Promise<Health>;
}

/** { [urlHash]: ok|dead|unknown } cho cac URL hop le (trung lap / khong an toan bi bo qua). */
export async function checkHealth(urls: unknown[], opts: CheckOptions = {}): Promise<Record<string, Health>> {
  const valid = [...new Set(urls.map(safeTarget).filter((u): u is string => Boolean(u)))].slice(0, HEALTH_MAX_URLS);
  const run = opts.probeFn ?? ((u: string) => probe(u));
  const results = await pool(valid, HEALTH_CONCURRENCY, run);
  return Object.fromEntries(valid.map((u, i) => [urlHash(u), results[i]]));
}
