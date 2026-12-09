// Last-good snapshot (spec v5 1.2) - fallback cuoi cung khi nguon chet / circuit mo.
// Nguon ban du phong: DB (Phase 2, ban cron chup gan nhat) + ban moi nhat trong bo nho instance + file commit san
// data/last-good/<resource>.json -> lay ban MOI NHAT con trong han. DB duoc gan tu phia server (setLastGoodDb trong
// cache.ts) de module nay khong import Turso (kiem thu / client khong dung toi DB).
// Ban qua tuoi toi da (TTL.<resource>.lastGoodMaxAge) hoac sai du lieu (so <= 0, NaN, rong) -> coi nhu KHONG co
// (UI hien "Nguon dang bao tri", tuyet doi khong hien bang rong / so 0 / NaN).
// File seed la du lieu THAT lay tu nguon (scripts/last-good-from-samples.ts sinh tu docs/data/samples), co fetchedAt that.
import goldSeed from "../../data/last-good/gold.json";
import fxSeed from "../../data/last-good/fx.json";
import interestSeed from "../../data/last-good/interest.json";
import fxbankSeed from "../../data/last-good/fxbank.json";
import { DB_LAST_GOOD, TTL } from "./ttl";
import type { Resource, ResourceData, Snapshot } from "./types";

const SEEDS: Record<Resource, unknown> = { gold: goldSeed, fx: fxSeed, interest: interestSeed, fxbank: fxbankSeed };
const memory = new Map<Resource, Snapshot<unknown[]>>();

/** Doc ban moi nhat cua resource tu DB (null = chua co / chua cau hinh). */
export type LastGoodDbReader = (resource: Resource) => Promise<unknown>;
let dbReader: LastGoodDbReader | null = null;
const dbCheckedAt = new Map<Resource, number>();

/** Gan nguon DB cho last-good (server). null = bo (kiem thu). */
export function setLastGoodDb(reader: LastGoodDbReader | null): void {
  dbReader = reader;
  dbCheckedAt.clear();
}

const dbInflight = new Map<Resource, Promise<void>>();

/**
 * Nap ban moi nhat tu DB vao bo nho: toi da 1 lan / DB_LAST_GOOD.recheckMs / resource / instance. Loi -> bo qua.
 * Cho toi da `budgetMs`; doc cham hon van chay tiep nen (ket qua vao bo nho cho request sau).
 */
async function refreshFromDb(resource: Resource, now: number, budgetMs: number): Promise<void> {
  if (!dbReader) return;
  let job = dbInflight.get(resource);
  if (!job) {
    const last = dbCheckedAt.get(resource);
    if (last !== undefined && now - last < DB_LAST_GOOD.recheckMs) return;
    dbCheckedAt.set(resource, now);
    const reader = dbReader;
    job = (async () => {
      try {
        const snap = validSnapshot(resource, await reader(resource));
        if (snap) saveLastGood(resource, snap);
      } catch (err) {
        console.warn(`[data] ${resource}: không đọc được last-good từ DB – ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        dbInflight.delete(resource);
      }
    })();
    dbInflight.set(resource, job);
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([job, new Promise<void>((resolve) => { timer = setTimeout(resolve, budgetMs); })]);
  } finally {
    clearTimeout(timer);
  }
}

const pos = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n > 0;
const posOrNull = (n: unknown) => n === null || pos(n);

/** Kiem tung dong theo resource: khong de lot so 0 / NaN / thieu truong ra UI. */
const ITEM_OK: Record<Resource, (x: Record<string, unknown>) => boolean> = {
  gold: (x) => typeof x.id === "string" && typeof x.name === "string" && pos(x.buy) && pos(x.sell),
  fx: (x) => typeof x.code === "string" && posOrNull(x.buy) && posOrNull(x.transfer) && posOrNull(x.sell) && posOrNull(x.mid) && [x.buy, x.transfer, x.sell, x.mid].some(pos),
  interest: (x) => typeof x.bank === "string" && typeof x.termMonths === "number" && x.termMonths >= 0 && pos(x.rate),
  fxbank: (x) => typeof x.bank === "string" && typeof x.code === "string" && posOrNull(x.buyCash) && posOrNull(x.buyTransfer) && posOrNull(x.sell) && [x.buyCash, x.buyTransfer, x.sell].some(pos),
};

/** Kiem shape snapshot (file / bo nho). Sai -> null. */
export function validSnapshot<K extends Resource>(resource: K, v: unknown): Snapshot<ResourceData[K]> | null {
  if (typeof v !== "object" || v === null) return null;
  const s = v as { data?: unknown; fetchedAt?: unknown; sources?: unknown };
  if (!Array.isArray(s.data) || !s.data.length || typeof s.fetchedAt !== "string" || !Number.isFinite(Date.parse(s.fetchedAt))) return null;
  if (!s.data.every((x) => typeof x === "object" && x !== null && ITEM_OK[resource](x as Record<string, unknown>))) return null;
  const sources = Array.isArray(s.sources) ? s.sources.filter((x): x is string => typeof x === "string") : [];
  return { data: s.data as ResourceData[K], fetchedAt: s.fetchedAt, sources };
}

/** Ghi ban moi nhat vao bo nho (sau moi lan lay nguon thanh cong). DB do cron /api/cron/snapshot ghi (Phase 2). */
export function saveLastGood<K extends Resource>(resource: K, snap: Snapshot<ResourceData[K]>): void {
  const cur = memory.get(resource);
  if (!cur || Date.parse(snap.fetchedAt) >= Date.parse(cur.fetchedAt)) memory.set(resource, snap as Snapshot<unknown[]>);
}

/** Ban du phong moi nhat con trong han; null = khong co (UI: "Nguon dang bao tri"). */
export async function readLastGood<K extends Resource>(resource: K, now: number = Date.now()): Promise<Snapshot<ResourceData[K]> | null> {
  const maxAgeMs = TTL[resource].lastGoodMaxAge * 1000;
  const pick = (): Snapshot<ResourceData[K]> | null => {
    const candidates = [validSnapshot(resource, memory.get(resource)), validSnapshot(resource, SEEDS[resource])]
      .filter((s): s is Snapshot<ResourceData[K]> => s !== null && now - Date.parse(s.fetchedAt) <= maxAgeMs);
    candidates.sort((a, b) => Date.parse(b.fetchedAt) - Date.parse(a.fetchedAt));
    return candidates[0] ?? null;
  };
  // Da co ban du phong trong tay -> chi cho DB ngan (khong lam cham trang); chua co gi -> cho du timeoutMs.
  await refreshFromDb(resource, now, pick() ? DB_LAST_GOOD.quickMs : DB_LAST_GOOD.timeoutMs);
  return pick();
}

/** Kiem thu. */
export function resetLastGoodMemory(): void {
  memory.clear();
  dbCheckedAt.clear();
  dbInflight.clear();
}
