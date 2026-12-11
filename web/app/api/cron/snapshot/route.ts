import { NextResponse } from "next/server";
import { requireCron } from "@/lib/cron";
import { getData } from "@/lib/data/cache";
import { RESOURCES, writeSnapshot } from "@/lib/data/snapshot";
import { snapshotDb } from "@/lib/data/snapshot-db";
import type { Resource } from "@/lib/data/types";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const NO_STORE = { "Cache-Control": "no-store" };

interface ResourceResult {
  resource: Resource;
  status: "ok" | "stale-skip" | "no-data";
  items: number; // so dong du lieu nguon tra
  written: number; // so dong DB thuc su chen / cap nhat
  source?: string;
  fetchedAt?: string;
}

/**
 * Chup snapshot vao DB lich su (spec v5 Phase 2.4) - goi tu .github/workflows/snapshot.yml moi 3 gio (repo private):
 *   curl -H "Authorization: Bearer $CRON_SECRET" https://diejj.vercel.app/api/cron/snapshot[?resource=gold]
 * - Token so sanh hang thoi gian (lib/cron.js). Sai / thieu -> 401, KHONG doc nguon, KHONG ghi DB.
 * - Dung lai Data Cache Phase 1 (getData) -> khong goi them nguon ngoai TTL.
 * - Chi ghi du lieu MOI (live / cache). Nguon chet (dang dung last-good) -> bo qua, khong ghi lai ban cu thanh diem moi.
 * - Idempotent: upsert theo (resource, item_key, captured_day), captured_at = gio lay tu nguon -> chay lai khong them dong.
 */
async function snapshot(request: Request): Promise<Response> {
  const denied = requireCron(request);
  if (denied) return denied;
  const started = Date.now();
  const param = new URL(request.url).searchParams.get("resource") ?? "all";
  const list: readonly Resource[] = param === "all" ? RESOURCES : RESOURCES.filter((r) => r === param);
  if (!list.length) {
    return NextResponse.json({ ok: false, error: "resource phải là gold | fx | interest | fxbank | all", code: "bad_resource" }, { status: 400, headers: NO_STORE });
  }
  const exec = snapshotDb();
  if (!exec) {
    return NextResponse.json({ ok: false, error: "Chưa cấu hình DB lịch sử (TURSO_DATABASE_URL / TURSO_AUTH_TOKEN)", code: "db_unconfigured" }, { status: 503, headers: NO_STORE });
  }
  try {
    const results = await Promise.all(
      list.map(async (resource): Promise<ResourceResult> => {
        const res = await getData(resource);
        if (!res) return { resource, status: "no-data", items: 0, written: 0 };
        if (res.stale) return { resource, status: "stale-skip", items: res.data.length, written: 0, source: res.source, fetchedAt: res.fetchedAt };
        const written = await writeSnapshot(exec, resource, { data: res.data, fetchedAt: res.fetchedAt, sources: [] }, "update");
        return { resource, status: "ok", items: res.data.length, written, source: res.source, fetchedAt: res.fetchedAt };
      }),
    );
    const items = results.reduce((n, r) => n + r.written, 0);
    return NextResponse.json({ ok: true, resource: param, items, ms: Date.now() - started, results }, { headers: NO_STORE });
  } catch (err) {
    console.error(`[data] cron snapshot lỗi ghi DB – ${err instanceof Error ? err.message : String(err)}`);
    return NextResponse.json({ ok: false, resource: param, error: "Không ghi được DB lịch sử, sẽ thử lại ở lượt sau", code: "db_error", ms: Date.now() - started }, { status: 503, headers: NO_STORE });
  }
}

export const GET = snapshot;
export const POST = snapshot;
