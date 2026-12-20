// Doc kho lich su (data_snapshot) cho trang luu tru theo ngay. Data Cache (unstable_cache): ngay DA QUA khong doi
// -> giu 1 ngay; danh sach ngay / ngay hom nay -> 10 phut. DB chua cau hinh / loi -> null / [] (trang 404, sitemap rong).
import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { vnDay } from "@/lib/data/snapshot";
import { snapshotDb } from "@/lib/data/snapshot-db";
import type { FxBankItem, FxItem, GoldItem } from "@/lib/data/types";
import { buildFxDayPage, buildGoldDayPage, dayFromSlug, type DaySnap } from "./daily";
import type { PageModel, SeriesPoint } from "./common";
import { listDays, neighborDays, readDay, readRange } from "./daily-db";

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);

export interface DayBundle {
  kind: "gold" | "fx";
  cur: DaySnap<unknown>;
  prev: DaySnap<unknown> | null;
  nextDay: string | null;
  series: SeriesPoint[];
  usd: FxItem | null;
  fxbank: FxBankItem[] | null;
}

/** Toan bo du lieu 1 trang ngay (5-6 truy van nho, deu di qua chi muc). */
async function loadBundle(kind: "gold" | "fx", day: string): Promise<DayBundle | null> {
  const exec = snapshotDb();
  if (!exec) return null;
  const cur = await readDay<unknown>(exec, kind, day);
  if (!cur) return null;
  const nb = await neighborDays(exec, kind, day);
  const [prev, series, fxDay, bankDay] = await Promise.all([
    nb.prev ? readDay<unknown>(exec, kind, nb.prev) : Promise.resolve(null),
    readRange(exec, kind, kind === "gold" ? "pnj-sjc" : "USD", addDays(day, -29), day),
    kind === "gold" ? readDay<FxItem>(exec, "fx", day) : Promise.resolve(null),
    kind === "fx" ? readDay<FxBankItem>(exec, "fxbank", day) : Promise.resolve(null),
  ]);
  const usd = fxDay?.items.find((f) => f.code === "USD" && f.source === "Vietcombank") ?? null;
  return { kind, cur, prev, nextDay: nb.next, series, usd, fxbank: bankDay?.items ?? null };
}

const bundlePast = unstable_cache(loadBundle, ["day-archive", "v1", "past"], { revalidate: 86400, tags: ["data:history"] });
const bundleToday = unstable_cache(loadBundle, ["day-archive", "v1", "today"], { revalidate: 600, tags: ["data:history"] });

/** PageModel trang ngay tu slug "dd-mm-yyyy" (null -> 404). Ngay tuong lai -> null, khong doc DB. */
export const loadDayPage = cache(async (kind: "gold" | "fx", slug: string): Promise<PageModel | null> => {
  const day = dayFromSlug(slug);
  const now = Date.now();
  const today = vnDay(now);
  if (!day || day > today) return null;
  let b: DayBundle | null;
  try {
    b = await (day < today ? bundlePast(kind, day) : bundleToday(kind, day));
  } catch (err) {
    console.error(`[daily] ${kind} ${day}: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
  if (!b) return null;
  const input = { cur: b.cur, prev: b.prev, nextDay: b.nextDay, series: b.series, usd: b.usd, fxbank: b.fxbank };
  return kind === "gold"
    ? buildGoldDayPage(input as Parameters<typeof buildGoldDayPage>[0] & { cur: DaySnap<GoldItem> }, now)
    : buildFxDayPage(input as Parameters<typeof buildFxDayPage>[0] & { cur: DaySnap<FxItem> }, now);
});

export const cachedDays = unstable_cache(
  async (resource: "gold" | "fx"): Promise<string[]> => {
    const exec = snapshotDb();
    return exec ? listDays(exec, resource) : [];
  },
  ["day-archive", "v1", "days"],
  { revalidate: 600, tags: ["data:history"] },
);

/** Danh sach ngay (an toan: loi -> []). */
export async function daysOf(resource: "gold" | "fx"): Promise<string[]> {
  try {
    return await cachedDays(resource);
  } catch {
    return [];
  }
}
