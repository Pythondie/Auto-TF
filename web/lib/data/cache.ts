// Tang Data Cache (spec v5 1.1-1.3): unstable_cache theo resource, revalidate + tag lay tu lib/data/ttl.ts.
// Chung moi instance / moi trang tren Vercel -> 100 luot xem chi kich 1 lan lam moi moi TTL.
// Ham ben trong NEM loi khi nguon loi -> unstable_cache KHONG luu ban loi; lop resolveData tra last-good.
import "server-only";
import { unstable_cache } from "next/cache";
import { after } from "next/server";
import { lastGoodResult, loadLive, resolveData } from "./load";
import { setLastGoodDb } from "./last-good";
import { readLatestSnapshot } from "./snapshot";
import { snapshotDb } from "./snapshot-db";
import { SSR_WAIT_MS, TTL } from "./ttl";
import type { DataResult, Resource, ResourceData, Snapshot } from "./types";

// Last-good uu tien ban cron chup gan nhat trong DB (Phase 2); khong co DB -> bo nho + file commit san.
setLastGoodDb(async (resource) => {
  const exec = snapshotDb();
  return exec ? readLatestSnapshot(exec, resource) : null;
});

type Cached<K extends Resource> = () => Promise<Snapshot<ResourceData[K]>>;

const CACHED: { [K in Resource]: Cached<K> } = {
  gold: unstable_cache(() => loadLive("gold"), ["data", "gold", "v1"], { revalidate: TTL.gold.cache, tags: ["data:gold"] }),
  fx: unstable_cache(() => loadLive("fx"), ["data", "fx", "v1"], { revalidate: TTL.fx.cache, tags: ["data:fx"] }),
  interest: unstable_cache(() => loadLive("interest"), ["data", "interest", "v1"], { revalidate: TTL.interest.cache, tags: ["data:interest"] }),
  fxbank: unstable_cache(() => loadLive("fxbank"), ["data", "fxbank", "v1"], { revalidate: TTL.fxbank.cache, tags: ["data:fxbank"] }),
};

/** DataResult cua resource (Data Cache -> nguon -> last-good) hoac null khi khong co gi de hien. Khong nem. */
export function getData<K extends Resource>(resource: K): Promise<DataResult<ResourceData[K]> | null> {
  return resolveData(resource, CACHED[resource] as Cached<K>);
}

/**
 * Cho trang render tu may chu: cho toi da `waitMs`. Cham hon -> tra ban last-good ngay (banner gio cu) va giu
 * function song (after) de lay xong -> luot sau co san trong Data Cache. Khong co gi -> null (client tu tai).
 */
export async function peekData<K extends Resource>(resource: K, waitMs: number = SSR_WAIT_MS): Promise<DataResult<ResourceData[K]> | null> {
  const work = getData(resource);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = Symbol("late");
  try {
    const hit = await Promise.race([work, new Promise<typeof late>((r) => { timer = setTimeout(() => r(late), waitMs); })]);
    if (hit !== late) return hit;
    after(() => work.then(() => undefined));
    return await lastGoodResult(resource);
  } finally {
    clearTimeout(timer);
  }
}
