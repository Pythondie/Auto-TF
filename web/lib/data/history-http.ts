// GET /api/data/history?resource=gold&item=pnj-sjc&range=30d (spec v5 Phase 2.6) -> [{ date, value, unit }]
//   - CHI ngay co du lieu that trong DB (khong noi suy, khong fill 0). Chua tich luy -> [] (200).
//   - Range gioi han 7d | 30d | 90d | 365d. Cache 1 gio: CDN (s-maxage) + Data Cache (1 truy van DB / item / gio).
//   - Khong co DB / DB loi -> 503 (khong 500, khong stack).
import "server-only";
import { unstable_cache } from "next/cache";
import { NextResponse } from "next/server";
import * as z from "zod/mini";
import { guardRead } from "@/lib/server";
import { readSeries, RESOURCES, sliceSeries, vnDay, type HistoryPoint } from "./snapshot";
import { snapshotDb } from "./snapshot-db";
import { HISTORY } from "./ttl";
import type { Resource } from "./types";

const RANGES = Object.keys(HISTORY.ranges) as (keyof typeof HISTORY.ranges)[];

const Query = z.object({
  resource: z.enum(RESOURCES as [Resource, ...Resource[]]),
  item: z.string().check(z.regex(/^[A-Za-z0-9-]{1,48}$/)),
  range: z.optional(z.enum(RANGES as [keyof typeof HISTORY.ranges, ...(keyof typeof HISTORY.ranges)[]])),
});

export const HISTORY_UNAVAILABLE = "Chưa có dữ liệu lịch sử, vui lòng thử lại sau";

// Chuoi toi da (365 ngay) cua 1 item - range ngan hon cat tu day. Loi DB -> nem -> unstable_cache khong luu ban loi.
// `day` (ngay gio VN) nam trong khoa cache: sang ngay moi doc DB lai ngay, khong giu chuoi cua hom qua toi 1 gio.
export const cachedSeries = unstable_cache(
  async (resource: Resource, item: string, day: string): Promise<HistoryPoint[]> => {
    const exec = snapshotDb();
    if (!exec) throw new Error("db_unconfigured");
    return readSeries(exec, resource, item, HISTORY.maxDays, Date.parse(`${day}T12:00:00+07:00`));
  },
  ["data-history", "v1"],
  { revalidate: HISTORY.cacheS, tags: ["data:history"] },
);

export async function historyResponse(request: Request): Promise<Response> {
  const denied = guardRead(request);
  if (denied) return denied;
  const sp = new URL(request.url).searchParams;
  const parsed = Query.safeParse({ resource: sp.get("resource") ?? undefined, item: sp.get("item") ?? undefined, range: sp.get("range") ?? undefined });
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Tham số không hợp lệ: resource = gold | fx | interest | fxbank, item = mã mục, range = 7d | 30d | 90d | 365d", code: "bad_query" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  const { resource, item } = parsed.data;
  const range = parsed.data.range ?? "30d";
  if (!snapshotDb()) {
    return NextResponse.json({ error: HISTORY_UNAVAILABLE, code: "history_unavailable" }, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "300" } });
  }
  try {
    const points = sliceSeries(await cachedSeries(resource, item, vnDay(Date.now())), HISTORY.ranges[range]);
    const headers: Record<string, string> = {
      "Cache-Control": `public, s-maxage=${HISTORY.cacheS}, stale-while-revalidate=${HISTORY.cacheS * 4}`,
      "X-Data-Points": String(points.length),
    };
    if (points.length) headers["X-Data-Since"] = points[0].date;
    return NextResponse.json(points, { headers });
  } catch (err) {
    console.error(`[data] /api/data/history ${resource}/${item} lỗi – ${err instanceof Error ? err.message : String(err)}`);
    return NextResponse.json({ error: HISTORY_UNAVAILABLE, code: "history_unavailable" }, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "300" } });
  }
}
