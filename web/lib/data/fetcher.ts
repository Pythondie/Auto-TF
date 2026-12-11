// Adapter mang cho nguon du lieu (spec v5 1.2): timeout 5 giay (AbortController), thu lai 1 lan CHI khi loi mang /
// timeout / 5xx (KHONG thu lai 4xx), UA ro rang. KHONG gui Referer gia, KHONG xoay UA de lach chan.
// Bien dem module-level (request toi tung host + so luot lam moi tung resource) -> do "100 luot xem -> ? request nguon":
//   - in ra log "[data] source-requests {...}" khi tien trinh thoat
//   - ENV DATA_COUNTER_FILE=<prefix>: ghi them <prefix>.<pid>.json (scripts/loadtest-data.ts doc file nay).
import { writeFileSync } from "node:fs";
import { FETCH } from "./ttl";
import { SourceError } from "./types";

export type FetchImpl = (input: string, init?: RequestInit) => Promise<Response>;

export interface FetchOptions {
  timeoutMs?: number;
  retries?: number;
  accept?: string;
  fetchImpl?: FetchImpl;
  /** POST JSON cho nguon chi tra du lieu qua POST (BIDV ExchangeDetailServlet). Mac dinh GET. */
  postJson?: string;
}

interface Counter {
  counts: Record<string, number>; // request that su toi tung host (ke ca lan thu lai)
  rounds: Record<string, number>; // so luot adapter thuc su chay (moi luot co the goi 1-2 nguon)
  total: number;
}

const counter: Counter = { counts: {}, rounds: {}, total: 0 };
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let exitHooked = false;

function flushCounter(): void {
  const prefix = process.env.DATA_COUNTER_FILE;
  if (!prefix) return;
  try {
    writeFileSync(`${prefix}.${process.pid}.json`, JSON.stringify(counter));
  } catch {
    // khong ghi duoc file dem (vd he thong file chi doc) -> bo qua, khong anh huong request
  }
}

function touchCounter(): void {
  if (!exitHooked && typeof process.once === "function") {
    exitHooked = true;
    process.once("exit", () => {
      console.info("[data] source-requests", JSON.stringify(counter));
      flushCounter();
    });
  }
  if (process.env.DATA_COUNTER_FILE && !flushTimer) {
    flushTimer = setTimeout(() => {
      flushTimer = null;
      flushCounter();
    }, 100);
    flushTimer.unref?.();
  }
}

/** Ghi nhan 1 luot adapter chay that (goi tu lop load, sau single-flight + circuit). */
export function countRound(resource: string): void {
  counter.rounds[resource] = (counter.rounds[resource] || 0) + 1;
  touchCounter();
}

/** Ban sao bo dem (kiem thu / log). */
export function sourceCounter(): Counter {
  return { counts: { ...counter.counts }, rounds: { ...counter.rounds }, total: counter.total };
}

export function resetSourceCounter(): void {
  counter.counts = {};
  counter.rounds = {};
  counter.total = 0;
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "invalid-url";
  }
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

type AttemptOptions = Required<Omit<FetchOptions, "retries" | "postJson">> & { postJson?: string };

/**
 * 1 lan goi: timeout bao TRON ca nhan header lan doc body (truoc day chi bao toi luc co header -> nguon gui header
 * roi treo body lam request treo toi khi function bi giet). Het gio -> huy ket noi, nem SourceError "timeout".
 */
async function attempt(url: string, opts: AttemptOptions): Promise<{ ok: boolean; status: number; text: string }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs);
  counter.counts[hostOf(url)] = (counter.counts[hostOf(url)] || 0) + 1;
  counter.total += 1;
  touchCounter();
  // Body cung bi huy khi abort (fetch that); fetchImpl gia lap co the bo qua signal -> dua them vao race
  const aborted = new Promise<never>((_, reject) => {
    ctrl.signal.addEventListener("abort", () => reject(new SourceError("timeout", `timeout ${opts.timeoutMs}ms`)), { once: true });
  });
  aborted.catch(() => undefined);
  try {
    const res = await Promise.race([opts.fetchImpl(url, {
      method: opts.postJson === undefined ? "GET" : "POST",
      headers: opts.postJson === undefined
        ? { "User-Agent": FETCH.userAgent, Accept: opts.accept }
        : { "User-Agent": FETCH.userAgent, Accept: opts.accept, "Content-Type": "application/json" },
      ...(opts.postJson === undefined ? {} : { body: opts.postJson }),
      signal: ctrl.signal,
      cache: "no-store", // tang cache cua ta lo; khong de fetch cache cua Next luu ban loi
      redirect: "follow",
    }), aborted]);
    if (!res.ok) {
      // bo body de giai phong ket noi
      await res.body?.cancel().catch(() => undefined);
      return { ok: false, status: res.status, text: "" };
    }
    return { ok: true, status: res.status, text: await Promise.race([res.text(), aborted]) };
  } catch (err) {
    if (err instanceof SourceError) throw err;
    if (ctrl.signal.aborted) throw new SourceError("timeout", `timeout ${opts.timeoutMs}ms`);
    throw new SourceError("network", err instanceof Error ? err.message.slice(0, 120) : "network error");
  } finally {
    clearTimeout(timer);
  }
}

/** GET (hoac POST JSON) -> text. Nem SourceError (http co status). Thu lai 1 lan khi loi mang / timeout / 5xx. */
export async function fetchText(url: string, options: FetchOptions = {}): Promise<string> {
  const opts: AttemptOptions = {
    timeoutMs: options.timeoutMs ?? FETCH.timeoutMs,
    accept: options.accept ?? "*/*",
    fetchImpl: options.fetchImpl ?? ((input: string, init?: RequestInit) => fetch(input, init)),
    postJson: options.postJson,
  };
  const retries = options.retries ?? FETCH.retries;
  let last: SourceError = new SourceError("network", "chưa gọi");
  for (let i = 0; i <= retries; i++) {
    if (i > 0) await sleep(300);
    try {
      const res = await attempt(url, opts);
      if (res.ok) return res.text;
      last = new SourceError("http", `HTTP ${res.status}`, res.status);
      if (res.status < 500) throw last; // 4xx (vd 403 Cloudflare): KHONG thu lai
    } catch (err) {
      if (!(err instanceof SourceError)) throw err;
      last = err;
      if (err.kind === "http" && (err.status ?? 0) < 500) throw err;
    }
  }
  throw last;
}

/** GET JSON (parse loi -> SourceError "parse"). */
export async function fetchJson(url: string, options: FetchOptions = {}): Promise<unknown> {
  const text = await fetchText(url, { accept: "application/json", ...options });
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new SourceError("parse", "JSON không hợp lệ");
  }
}

/** GET XML dang text (parse bang regex o adapter, khong can thu vien XML). */
export function fetchXml(url: string, options: FetchOptions = {}): Promise<string> {
  return fetchText(url, { accept: "application/xml,text/xml", ...options });
}

/** GET HTML dang text. */
export function fetchHtml(url: string, options: FetchOptions = {}): Promise<string> {
  return fetchText(url, { accept: "text/html", ...options });
}

/** URL nguon: ENV ghi de (kiem thu nguon chet bang URL sai), "off" = tat nguon. */
export function sourceUrl(envName: string, fallback: string): string | null {
  const v = process.env[envName]?.trim();
  if (!v) return fallback;
  return v.toLowerCase() === "off" ? null : v;
}
