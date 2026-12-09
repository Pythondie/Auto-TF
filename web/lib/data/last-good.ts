// Last-good snapshot (spec v5 1.2) - fallback cuoi cung khi nguon chet / circuit mo.
// Thu tu doc: (Phase 2: DB) -> ban moi nhat trong bo nho instance -> file commit san data/last-good/<resource>.json.
// Ban qua tuoi toi da (TTL.<resource>.lastGoodMaxAge) hoac sai du lieu (so <= 0, NaN, rong) -> coi nhu KHONG co
// (UI hien "Nguon dang bao tri", tuyet doi khong hien bang rong / so 0 / NaN).
// File seed la du lieu THAT lay tu nguon (scripts/last-good-from-samples.ts sinh tu docs/data/samples), co fetchedAt that.
import goldSeed from "../../data/last-good/gold.json";
import fxSeed from "../../data/last-good/fx.json";
import interestSeed from "../../data/last-good/interest.json";
import { TTL } from "./ttl";
import type { Resource, ResourceData, Snapshot } from "./types";

const SEEDS: Record<Resource, unknown> = { gold: goldSeed, fx: fxSeed, interest: interestSeed };
const memory = new Map<Resource, Snapshot<unknown[]>>();

const pos = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n > 0;
const posOrNull = (n: unknown) => n === null || pos(n);

/** Kiem tung dong theo resource: khong de lot so 0 / NaN / thieu truong ra UI. */
const ITEM_OK: Record<Resource, (x: Record<string, unknown>) => boolean> = {
  gold: (x) => typeof x.id === "string" && typeof x.name === "string" && pos(x.buy) && pos(x.sell),
  fx: (x) => typeof x.code === "string" && posOrNull(x.buy) && posOrNull(x.transfer) && posOrNull(x.sell) && posOrNull(x.mid) && [x.buy, x.transfer, x.sell, x.mid].some(pos),
  interest: (x) => typeof x.bank === "string" && typeof x.termMonths === "number" && x.termMonths >= 0 && pos(x.rate),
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

/** Ghi ban moi nhat (sau moi lan lay nguon thanh cong). Phase 2 ghi them vao DB. */
export function saveLastGood<K extends Resource>(resource: K, snap: Snapshot<ResourceData[K]>): void {
  const cur = memory.get(resource);
  if (!cur || Date.parse(snap.fetchedAt) >= Date.parse(cur.fetchedAt)) memory.set(resource, snap as Snapshot<unknown[]>);
}

/** Ban du phong moi nhat con trong han; null = khong co (UI: "Nguon dang bao tri"). */
export async function readLastGood<K extends Resource>(resource: K, now: number = Date.now()): Promise<Snapshot<ResourceData[K]> | null> {
  const maxAgeMs = TTL[resource].lastGoodMaxAge * 1000;
  const candidates = [validSnapshot(resource, memory.get(resource)), validSnapshot(resource, SEEDS[resource])]
    .filter((s): s is Snapshot<ResourceData[K]> => s !== null && now - Date.parse(s.fetchedAt) <= maxAgeMs);
  candidates.sort((a, b) => Date.parse(b.fetchedAt) - Date.parse(a.fetchedAt));
  return candidates[0] ?? null;
}

/** Kiem thu. */
export function resetLastGoodMemory(): void {
  memory.clear();
}
