// Ghep cac tang duoi Data Cache theo DUNG thu tu spec v5 1.1:
//   single-flight -> circuit breaker (theo resource) -> adapter nguon -> (that bai) last-good.
// Ham thuan, khong phu thuoc Next (kiem thu bang node --test). Lop Data Cache (unstable_cache) o lib/data/cache.ts.
import { singleFlight } from "./single-flight";
import { withCircuit } from "./circuit";
import { countRound, type FetchImpl } from "./fetcher";
import { readLastGood, saveLastGood } from "./last-good";
import { LIVE_WINDOW_MS, SINGLE_FLIGHT_GRACE_MS } from "./ttl";
import { loadGold } from "./adapters/gold";
import { loadFx } from "./adapters/fx";
import { loadInterest } from "./adapters/interest";
import { loadFxBank } from "./adapters/fxbank";
import type { DataResult, Resource, ResourceData, Snapshot } from "./types";

type Adapter<K extends Resource> = (fetchImpl?: FetchImpl) => Promise<Snapshot<ResourceData[K]>>;
const ADAPTERS: { [K in Resource]: Adapter<K> } = { gold: loadGold, fx: loadFx, interest: loadInterest, fxbank: loadFxBank };

// fetchedAt cua lan lay nguon gan nhat trong instance -> phan biet "live" (vua lay) voi "cache" (Data Cache tra lai)
const liveStamps = new Map<Resource, string>();

/** Lay moi tu nguon: single-flight -> circuit -> adapter. Thanh cong: luu last-good. That bai: nem loi. */
export function loadLive<K extends Resource>(resource: K, fetchImpl?: FetchImpl): Promise<Snapshot<ResourceData[K]>> {
  return singleFlight(`data:${resource}`, () =>
    withCircuit(resource, async () => {
      countRound(resource);
      const adapter = ADAPTERS[resource] as Adapter<K>;
      const snap = await adapter(fetchImpl);
      saveLastGood(resource, snap);
      liveStamps.set(resource, snap.fetchedAt);
      return snap;
    }),
    SINGLE_FLIGHT_GRACE_MS,
  );
}

/** Ban du phong dang DataResult (stale) hoac null khi khong co ban nao con han. */
export async function lastGoodResult<K extends Resource>(resource: K, now: number = Date.now()): Promise<DataResult<ResourceData[K]> | null> {
  const lg = await readLastGood(resource, now);
  return lg ? { data: lg.data, fetchedAt: lg.fetchedAt, source: "last-good", stale: true } : null;
}

/**
 * Ket qua cuoi cho route / trang: thu `attempt` (Data Cache -> loadLive); loi -> last-good (stale: true);
 * khong co last-good -> null. KHONG BAO GIO nem (khong de 500 + stack ra client).
 */
export async function resolveData<K extends Resource>(
  resource: K,
  attempt: () => Promise<Snapshot<ResourceData[K]>>,
  now: () => number = Date.now,
): Promise<DataResult<ResourceData[K]> | null> {
  try {
    const snap = await attempt();
    const live = liveStamps.get(resource) === snap.fetchedAt && now() - Date.parse(snap.fetchedAt) < LIVE_WINDOW_MS;
    return { data: snap.data, fetchedAt: snap.fetchedAt, source: live ? "live" : "cache", stale: false };
  } catch (err) {
    const fallback = await lastGoodResult(resource, now()).catch(() => null);
    console.warn(`[data] ${resource}: ${fallback ? `dùng last-good lúc ${fallback.fetchedAt}` : "KHÔNG có last-good"} – ${err instanceof Error ? err.message : String(err)}`);
    return fallback;
  }
}
