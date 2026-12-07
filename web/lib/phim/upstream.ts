// Goi API metadata cua nguon (CHI JSON, khong bao gio video): timeout 5 giay / lan (AbortController),
// thu lai 1 lan khi het gio / loi mang / 5xx. Loi tra ve co cau truc (PhimError) -> route map sang HTTP 504/404/502.
import type { PhimErrorCode } from "./types";

export const HTTP_STATUS: Record<PhimErrorCode, number> = { UPSTREAM_TIMEOUT: 504, NOT_FOUND: 404, UPSTREAM_ERROR: 502, MAINTENANCE: 503 };

export const ERROR_MESSAGE: Record<PhimErrorCode, string> = {
  UPSTREAM_TIMEOUT: "Nguồn phim phản hồi quá chậm – thử lại sau ít phút nhé.",
  NOT_FOUND: "Không tìm thấy phim này.",
  UPSTREAM_ERROR: "Nguồn phim đang gặp sự cố – thử lại sau ít phút nhé.",
  MAINTENANCE: "Nguồn đang bảo trì, thử lại sau",
};

export class PhimError extends Error {
  readonly code: PhimErrorCode;
  constructor(code: PhimErrorCode) {
    super(code);
    this.name = "PhimError";
    this.code = code;
  }
  get status(): number {
    return HTTP_STATUS[this.code];
  }
}

/** Moi loi bat ky -> PhimError (khong lo thong diep / URL goc). */
export function toPhimError(err: unknown): PhimError {
  if (err instanceof PhimError) return err;
  const code = (err as { code?: unknown })?.code;
  if (code === "UPSTREAM_TIMEOUT" || code === "NOT_FOUND" || code === "UPSTREAM_ERROR" || code === "MAINTENANCE") return new PhimError(code);
  return new PhimError("UPSTREAM_ERROR");
}

export interface FetchJsonOptions {
  timeoutMs?: number;
  retries?: number;
  userAgent?: string;
  fetchImpl?: typeof fetch;
}

type Attempt = { ok: true; data: unknown } | { ok: false; error: PhimError; retry: boolean };

async function attempt(url: string, timeoutMs: number, userAgent: string, fetchImpl: typeof fetch): Promise<Attempt> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      headers: { Accept: "application/json", "User-Agent": userAgent },
      signal: ctrl.signal,
      cache: "no-store",
      redirect: "follow",
    });
    if (res.status === 404) return { ok: false, error: new PhimError("NOT_FOUND"), retry: false };
    if (!res.ok) return { ok: false, error: new PhimError("UPSTREAM_ERROR"), retry: res.status >= 500 || res.status === 429 };
    try {
      return { ok: true, data: await res.json() };
    } catch {
      return { ok: false, error: new PhimError("UPSTREAM_ERROR"), retry: false };
    }
  } catch (err) {
    const timedOut = ctrl.signal.aborted || (err as { name?: string })?.name === "AbortError";
    return { ok: false, error: new PhimError(timedOut ? "UPSTREAM_TIMEOUT" : "UPSTREAM_ERROR"), retry: true };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchJson(url: string, opts: FetchJsonOptions = {}): Promise<unknown> {
  const { timeoutMs = 5000, retries = 1, userAgent = "PhimModule/1.0", fetchImpl = fetch } = opts;
  let last: PhimError = new PhimError("UPSTREAM_ERROR");
  for (let i = 0; i <= retries; i += 1) {
    const r = await attempt(url, timeoutMs, userAgent, fetchImpl);
    if (r.ok) return r.data;
    last = r.error;
    if (!r.retry) break;
  }
  throw last;
}
