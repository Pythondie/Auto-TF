// Circuit breaker (spec v5 1.2): dem loi lien tiep theo key trong Map module-level (1 instance).
//   closed --(3 loi lien tiep)--> open 10 phut (khong goi nguon, lop tren tra last-good ngay)
//   open --(het 10 phut)--> half-open: cho DUNG 1 request thu -> thanh cong: closed / loi: open them 10 phut.
// Key: resource ("gold") cho ca adapter + "resource:nguon" ("gold:sjc") cho tung nguon trong adapter
// -> 1 nguon bi chan (SJC 403) khong keo ca resource, cung khong bi goi lien tuc.
import { CIRCUIT } from "./ttl";
import { SourceError } from "./types";

export type CircuitStatus = "closed" | "open" | "half-open";

interface State {
  status: CircuitStatus;
  fails: number;
  openedAt: number;
  probing: boolean;
}

const circuits = new Map<string, State>();

function state(key: string): State {
  let s = circuits.get(key);
  if (!s) {
    s = { status: "closed", fails: 0, openedAt: 0, probing: false };
    circuits.set(key, s);
  }
  return s;
}

/** Duoc phep goi nguon khong? (open qua han -> chuyen half-open va cho 1 request thu). */
export function canRequest(key: string, now: number = Date.now()): boolean {
  const s = state(key);
  if (s.status === "closed") return true;
  if (s.status === "open") {
    if (now - s.openedAt < CIRCUIT.openMs) return false;
    s.status = "half-open";
    s.probing = true;
    console.info(`[data] circuit ${key}: half-open (thử lại 1 request)`);
    return true;
  }
  // half-open: dang co 1 request thu -> cac request khac doi
  if (s.probing) return false;
  s.probing = true;
  return true;
}

export function recordSuccess(key: string): void {
  const s = state(key);
  if (s.status !== "closed") console.info(`[data] circuit ${key}: closed (nguồn hoạt động lại)`);
  s.status = "closed";
  s.fails = 0;
  s.probing = false;
}

export function recordFailure(key: string, reason: string, now: number = Date.now()): void {
  const s = state(key);
  s.probing = false;
  if (s.status === "half-open") {
    s.status = "open";
    s.openedAt = now;
    console.warn(`[data] circuit ${key}: open (request thử lỗi: ${reason}) – nghỉ ${CIRCUIT.openMs / 60_000} phút`);
    return;
  }
  s.fails += 1;
  if (s.fails >= CIRCUIT.failThreshold && s.status === "closed") {
    s.status = "open";
    s.openedAt = now;
    console.warn(`[data] circuit ${key}: open (${s.fails} lỗi liên tiếp, lỗi cuối: ${reason}) – nghỉ ${CIRCUIT.openMs / 60_000} phút`);
  }
}

export function circuitStatus(key: string): CircuitStatus {
  return state(key).status;
}

/** Chay fn qua circuit: dang open -> nem SourceError("circuit-open") NGAY, khong goi nguon. */
export async function withCircuit<T>(key: string, fn: () => Promise<T>, now: () => number = Date.now): Promise<T> {
  if (!canRequest(key, now())) throw new SourceError("circuit-open", `circuit ${key} đang mở`);
  try {
    const out = await fn();
    recordSuccess(key);
    return out;
  } catch (err) {
    recordFailure(key, err instanceof Error ? err.message : String(err), now());
    throw err;
  }
}

/** Kiem thu. */
export function resetCircuits(): void {
  circuits.clear();
}
