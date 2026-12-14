// Monid (CHI server): doc MONID_API_KEY, kho dem han muc (Upstash dung chung moi instance; khong co -> bo nho),
// cache ket qua (unstable_cache) + ban tot gan nhat trong bo nho + nghi tam khi loi (khong goi lai lien tuc).
// Thieu key -> monidEnabled() = false -> moi tinh nang dung Monid tu an (trang 404, khong vao sitemap, nut an).
import "server-only";
import { after } from "next/server";
import { Redis } from "@upstash/redis";
import { cleanKey, memoryStore, MonidError, runFree, usage, type CounterStore, type MonidFeature } from "./core";

export { MonidError } from "./core";

function key(): string {
  if (process.env.MONID_ENABLED === "0") return "";
  return cleanKey(process.env.MONID_API_KEY);
}

/** Da cau hinh Monid (co key hop le va khong tat bang MONID_ENABLED=0). */
export function monidEnabled(): boolean {
  return key() !== "";
}

const cleanEnv = (v?: string) => String(v || "").replace(/[\s"']/g, "").replace(/^Bearer/i, "") || undefined;

let storeCache: CounterStore | null = null;
const memory = memoryStore();

function redisStore(redis: Redis): CounterStore {
  // Moi lenh loi (Upstash het han muc / mang) -> roi ve bo nho instance (van con maxCost 0 + han cua Monid chan phi)
  const safe = async <T>(fn: () => Promise<T>, fallback: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch {
      return fallback();
    }
  };
  return {
    incr: (k, ttl) =>
      safe(async () => {
        const [n] = await redis.pipeline().incr(k).expire(k, ttl, "NX").exec<[number, number]>();
        return Number(n);
      }, () => memory.incr(k, ttl)),
    decr: (k) => safe(async () => { await redis.decr(k); }, () => memory.decr(k)),
    get: (k) => safe(async () => Number((await redis.get<number>(k)) ?? 0), () => memory.get(k)),
    setFlag: (k, ttl) => safe(async () => { await redis.set(k, 1, { ex: ttl }); }, () => memory.setFlag(k, ttl)),
    hasFlag: (k) => safe(async () => (await redis.exists(k)) > 0, () => memory.hasFlag(k)),
  };
}

function store(): CounterStore {
  if (storeCache) return storeCache;
  const url = cleanEnv(process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL);
  const token = cleanEnv(process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN);
  storeCache = url && token ? redisStore(new Redis({ url, token, retry: false, signal: () => AbortSignal.timeout(2000) })) : memory;
  return storeCache;
}

/** Goi 1 endpoint mien phi cua Monid (allowlist + maxCost 0 + han muc). Nem MonidError. */
export function monidRun(endpoint: string, body: Record<string, unknown>, feature: MonidFeature, deadlineMs?: number): Promise<unknown> {
  return runFree(endpoint, body, feature, { key: key(), store: store(), fetch: globalThis.fetch.bind(globalThis), deadlineMs });
}

/** Luot da dung hom nay (UTC) - cho trang trang thai. Khong goi Monid. */
/** Deadline cho luot chay NEN (after): Monid co luc mat ~60 s (do thuc te); Vercel Fluid cho toi 300 s. */
export const BACKGROUND_DEADLINE_MS = 110_000;

/** Ticket cho phep GET hoi lai ket qua cua 1 tac vu nen (chi tao sau POST hop le) - kho chung moi instance. */
export async function setTicket(name: string, ttlSec: number): Promise<void> {
  await store().setFlag(`monid:ticket:${name}`, ttlSec);
}
export async function hasTicket(name: string): Promise<boolean> {
  return store().hasFlag(`monid:ticket:${name}`);
}

// --------------------------------------------------------------------------------------------- tac vu nen

const jobs = new Map<string, Promise<unknown>>();

export type Joined<T> = { done: true; value: T } | { done: false };

/**
 * Chay (hoac nhap vao tac vu dang chay cung khoa trong instance nay) va cho toi da `waitMs`.
 *  - Xong kip -> { done: true, value } (loi -> nem lai cho noi goi).
 *  - Chua xong -> { done: false } ngay; tac vu chay tiep NEN sau khi tra loi (after() - Vercel giu function toi
 *    maxDuration cua route). Lan hoi lai: cung instance -> nhap vao tac vu nay; instance khac -> chay lai voi cung
 *    khoa idempotency -> Monid cho luot dau xong roi tra cung ket qua (khong chay / tinh them luot).
 */
export async function startOrJoin<T>(jobKey: string, work: () => Promise<T>, waitMs: number): Promise<Joined<T>> {
  let job = jobs.get(jobKey) as Promise<T> | undefined;
  if (!job) {
    const created: Promise<T> = work().finally(() => {
      if (jobs.get(jobKey) === created) jobs.delete(jobKey);
    });
    created.catch(() => undefined); // loi duoc xu ly o noi cho; tranh unhandled rejection khi tra loi som
    jobs.set(jobKey, created);
    job = created;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = Symbol("late");
  try {
    const hit = await Promise.race([job, new Promise<typeof late>((r) => { timer = setTimeout(() => r(late), waitMs); })]);
    if (hit !== late) return { done: true, value: hit as T };
  } finally {
    clearTimeout(timer);
  }
  const running = job;
  try {
    after(() => running.then(() => undefined, () => undefined));
  } catch {
    /* ngoai pham vi request (vd. test) -> tac vu van chay trong tien trinh */
  }
  return { done: false };
}

export function monidUsage(): ReturnType<typeof usage> {
  return usage(store(), Date.now());
}

// --------------------------------------------------------------------------------------------- nghi tam + last-good

const FAIL_BACKOFF_MS: Partial<Record<MonidError["code"], number>> = {
  quota: 30 * 60_000,
  cooldown: 15 * 60_000,
  rate_limited: 15 * 60_000,
  auth: 60 * 60_000,
  blocked: 60 * 60_000,
  not_free: 6 * 3600_000,
  bad_input: 6 * 3600_000,
  timeout: 10_000, // Monid van chay xong -> lan thu lai (cung khoa idempotency, khong ton them luot) lay ket qua ngay
};
const failedUntil = new Map<string, number>();
const MAX_KEYS = 2000;

/** Khoa nay vua loi -> chua goi lai (tranh moi luot xem lai ton 1 luot Monid khi nguon dang loi). */
export function backingOff(cacheKey: string, now: number = Date.now()): boolean {
  const t = failedUntil.get(cacheKey);
  if (t === undefined) return false;
  if (t > now) return true;
  failedUntil.delete(cacheKey);
  return false;
}

const failedCode = new Map<string, MonidError["code"]>();

/** Ghi nhan loi (nghi tam theo ma loi) + 1 dong log ngan (chi ma loi, khong co key / noi dung) de chan doan tren Vercel. */
export function markFailed(cacheKey: string, err: unknown, now: number = Date.now()): MonidError["code"] {
  const code = err instanceof MonidError ? err.code : "upstream";
  failedUntil.set(cacheKey, now + (FAIL_BACKOFF_MS[code] ?? 10 * 60_000));
  failedCode.set(cacheKey, code);
  if (failedUntil.size > MAX_KEYS) failedUntil.delete(failedUntil.keys().next().value as string);
  if (failedCode.size > MAX_KEYS) failedCode.delete(failedCode.keys().next().value as string);
  console.warn(`[monid] ${cacheKey.slice(0, 80)}: ${code}${err instanceof MonidError ? "" : " (loi khong xac dinh)"}`);
  return code;
}

/** Ma loi gan nhat cua khoa (dang nghi tam) - de giao dien bao dung ly do. */
export function lastFailure(cacheKey: string): MonidError["code"] | null {
  return failedCode.get(cacheKey) ?? null;
}

export function resetMonidMemory(): void {
  failedUntil.clear();
  failedCode.clear();
}
