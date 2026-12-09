// Backfill lich su (spec v5 Phase 2.5) tu nguon lich su CONG KHAI (lib/data/adapters/history.ts):
//   gold <- PNJ get-gold-price-history (7 dong PNJ) · fx <- Vietcombank exchangerates (20 ma).
// - Moi nguon tuan tu, nghi BACKFILL.delayMs giua 2 request (1 req/s / nguon), 2 nguon chay song song.
// - Ghi `ON CONFLICT DO NOTHING`: khong bao gio de len ngay cron da chup that; chay lai = 0 dong moi.
// - Ngay nguon khong tra / tra rong / loi -> bo qua (KHONG noi suy, KHONG fill 0), ghi vao `missing`.
// - Ngay da du dong trong DB -> khong goi nguon (chay lai re, khong lam phien nguon).
import { BACKFILL } from "./ttl";
import { HISTORY_SOURCES, parsePnjHistory, parseVcbHistory } from "./adapters/history";
import { addDays, ensureSnapshotSchema, vnDay, writeSnapshot, type SqlExecutor } from "./snapshot";
import type { Resource, ResourceData, Snapshot } from "./types";

export type BackfillResource = Extract<Resource, "gold" | "fx">;
export const BACKFILL_RESOURCES: readonly BackfillResource[] = ["gold", "fx"];

/** So dong toi thieu / ngay de coi la "da co" (gold: 7 dong PNJ, fx: 20 ma VCB). */
const FULL_DAY: Record<BackfillResource, number> = { gold: 7, fx: 20 };

const PLAN: { [K in BackfillResource]: { url: (day: string) => string; parse: (json: unknown) => Snapshot<ResourceData[K]> | null } } = {
  gold: { url: HISTORY_SOURCES.pnj.url, parse: parsePnjHistory },
  fx: { url: HISTORY_SOURCES.vcb.url, parse: parseVcbHistory },
};

export interface BackfillOptions {
  exec: SqlExecutor | null; // null = dry-run (chi doc nguon, khong ghi)
  resources: readonly BackfillResource[];
  days: number; // so ngay lui lai, KHONG tinh hom nay (hom nay do cron chup)
  getJson: (url: string) => Promise<unknown>;
  now?: number;
  delayMs?: number;
  log?: (line: string) => void;
}

export interface BackfillReport {
  resource: BackfillResource;
  from: string;
  to: string;
  requested: number; // so ngay da goi nguon
  skipped: number; // ngay da du trong DB
  ok: number; // ngay nguon tra du lieu hop le
  written: number; // dong DB moi
  missing: string[]; // ngay nguon khong co / loi
  firstDay: string | null; // ngay som nhat co du lieu (DB + nguon)
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function existingDays(exec: SqlExecutor, resource: BackfillResource, from: string, to: string): Promise<Map<string, number>> {
  const res = await exec.execute({
    sql: `SELECT captured_day, COUNT(*) AS n FROM data_snapshot
          WHERE resource = ? AND captured_day BETWEEN ? AND ? GROUP BY captured_day`,
    args: [resource, from, to],
  });
  return new Map(Array.from(res.rows, (r) => [String(r.captured_day), Number(r.n)]));
}

async function backfillOne(resource: BackfillResource, o: Required<Omit<BackfillOptions, "resources" | "exec">> & { exec: SqlExecutor | null }): Promise<BackfillReport> {
  const today = vnDay(o.now);
  const to = addDays(today, -1);
  const from = addDays(today, -Math.min(Math.max(1, Math.floor(o.days)), BACKFILL.maxDays));
  const have = o.exec ? await existingDays(o.exec, resource, from, to) : new Map<string, number>();
  const report: BackfillReport = { resource, from, to, requested: 0, skipped: 0, ok: 0, written: 0, missing: [], firstDay: null };
  const plan = PLAN[resource];
  for (let day = to; day >= from; day = addDays(day, -1)) {
    if ((have.get(day) ?? 0) >= FULL_DAY[resource]) {
      report.skipped++;
      report.firstDay = day;
      continue;
    }
    if (report.requested > 0) await sleep(o.delayMs);
    report.requested++;
    let snap: Snapshot<ResourceData[BackfillResource]> | null = null;
    try {
      snap = plan.parse(await o.getJson(plan.url(day)));
    } catch (err) {
      o.log(`${resource} ${day}: lỗi nguồn – ${err instanceof Error ? err.message : String(err)}`);
    }
    // Nguon tra ngay khac (vd ngay le VCB tra ban gan nhat) -> khong gan nham sang ngay nay
    if (!snap || vnDay(snap.fetchedAt) !== day) {
      report.missing.push(day);
      continue;
    }
    report.ok++;
    report.firstDay = day;
    if (o.exec) report.written += await writeSnapshot(o.exec, resource, snap, "ignore");
  }
  o.log(`${resource}: ${from} → ${to} · gọi nguồn ${report.requested} ngày · có ${report.ok} · đã có sẵn ${report.skipped} · thiếu ${report.missing.length} · ghi mới ${report.written} dòng`);
  return report;
}

export async function runBackfill(options: BackfillOptions): Promise<BackfillReport[]> {
  const o = {
    exec: options.exec,
    days: options.days,
    getJson: options.getJson,
    now: options.now ?? Date.now(),
    delayMs: options.delayMs ?? BACKFILL.delayMs,
    log: options.log ?? (() => undefined),
  };
  if (o.exec) await ensureSnapshotSchema(o.exec);
  return Promise.all(options.resources.map((r) => backfillOne(r, o)));
}
