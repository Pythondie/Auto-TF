// Kiem tra song cua link nhung (embed) - CHI doc ma trang thai, khong doc / luu noi dung.
// Header giong ngu canh nhung that cua trinh duyet nguoi xem: UA trinh duyet + Referer = trang cua minh + Accept text/html
// (host embed tra 403 khi thieu Referer, trong khi iframe trong trinh duyet luon co Referer -> thieu header = bao "chet" sai).
// Phan loai: 2xx/3xx = "ok"; CHI 404/410 = "dead"; 403/429/5xx/het gio/loi mang = "unknown" (KHONG an khoi UI).
// HEAD truoc; 405/501 -> GET Range 0-1024. Toi da 2 request song song, timeout 4 giay, cache 6 gio / URL.
// Chi kiem URL https thuoc PHIM_EMBED_HOSTS (bat buoc khac rong) -> khong the dung lam may quet URL bat ky (SSRF).
import { embedAllowed } from "./normalize";
import { urlHash } from "./hash";

export type Health = "ok" | "dead" | "unknown";

export const HEALTH_TTL = 6 * 3600;
export const HEALTH_TIMEOUT_MS = 4000;
export const HEALTH_CONCURRENCY = 2;
export const HEALTH_MAX_URLS = 60;
export const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export function classify(status: number): Health {
  if (status === 404 || status === 410) return "dead";
  if (status >= 200 && status < 400) return "ok";
  return "unknown";
}

export interface ProbeOptions {
  referer: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

async function request(url: string, method: "HEAD" | "GET", o: Required<ProbeOptions>): Promise<number | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), o.timeoutMs);
  try {
    const headers: Record<string, string> = { "User-Agent": BROWSER_UA, Referer: o.referer, Accept: "text/html" };
    if (method === "GET") headers.Range = "bytes=0-1024";
    const res = await o.fetchImpl(url, { method, headers, signal: ctrl.signal, cache: "no-store", redirect: "follow" });
    if (method === "GET") await res.body?.cancel().catch(() => {});
    return res.status;
  } catch {
    return null; // het gio / loi mang -> unknown
  } finally {
    clearTimeout(timer);
  }
}

/** 1 URL -> ok / dead / unknown. */
export async function probe(url: string, opts: ProbeOptions): Promise<Health> {
  const o: Required<ProbeOptions> = { timeoutMs: HEALTH_TIMEOUT_MS, fetchImpl: fetch, ...opts };
  let status = await request(url, "HEAD", o);
  if (status === 405 || status === 501) status = await request(url, "GET", o);
  return status === null ? "unknown" : classify(status);
}

/** Chay fn tren items, toi da `limit` cai cung luc, giu thu tu ket qua. */
export async function pool<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export interface CheckOptions {
  embedHosts: string[];
  referer: string;
  /** Mac dinh: probe truc tiep. data layer truyen ban co cache 6 gio. */
  probeFn?: (url: string) => Promise<Health>;
}

/** { [urlHash]: ok|dead|unknown } cho cac URL hop le (trung lap / ngoai allowlist bi bo qua). */
export async function checkHealth(urls: unknown[], opts: CheckOptions): Promise<Record<string, Health>> {
  if (!opts.embedHosts.length) return {}; // khong co allowlist -> khong kiem gi (tranh thanh may goi host https bat ky)
  const valid = [...new Set(urls.map((u) => embedAllowed(u, opts.embedHosts)).filter(Boolean))].slice(0, HEALTH_MAX_URLS);
  const run = opts.probeFn ?? ((u: string) => probe(u, { referer: opts.referer }));
  const results = await pool(valid, HEALTH_CONCURRENCY, run);
  return Object.fromEntries(valid.map((u, i) => [urlHash(u), results[i]]));
}
