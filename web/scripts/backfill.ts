// Backfill lich su vao Turso tu nguon lich su cong khai (spec v5 Phase 2.5) - xem lib/data/backfill.ts.
// Chay tu may co mang ra nuoc ngoai (GitHub Actions: workflow snapshot.yml, job "backfill", workflow_dispatch):
//
//   cd web && TURSO_DATABASE_URL=... TURSO_AUTH_TOKEN=... \
//     node --no-warnings --import ./tests/register.mjs scripts/backfill.ts --days 365 [--resource gold|fx|all] [--dry-run]
//
// Lai suat + vang the gioi KHONG co nguon lich su cong khai -> khong backfill (tich luy tu ngay chay cron).
import { appendFileSync } from "node:fs";
import { createClient } from "@libsql/client/web";
import { BACKFILL_RESOURCES, runBackfill, type BackfillResource } from "../lib/data/backfill";
import { fetchJson } from "../lib/data/fetcher";
import type { SqlExecutor } from "../lib/data/snapshot";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

const dryRun = process.argv.includes("--dry-run");
const days = Number(arg("days") ?? 365);
const which = arg("resource") ?? "all";
const resources: BackfillResource[] = which === "all" ? [...BACKFILL_RESOURCES] : BACKFILL_RESOURCES.filter((r) => r === which);

if (!Number.isFinite(days) || days < 1 || !resources.length) {
  console.error("Dùng: --days <1-730> [--resource gold|fx|all] [--dry-run]");
  process.exit(2);
}

const url = process.env.TURSO_DATABASE_URL?.trim();
const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
if (!dryRun && (!url || !authToken)) {
  console.error("Thiếu TURSO_DATABASE_URL / TURSO_AUTH_TOKEN (hoặc chạy --dry-run).");
  process.exit(2);
}
const exec = dryRun ? null : (createClient({ url: url as string, authToken }) as unknown as SqlExecutor);

const started = Date.now();
const reports = await runBackfill({ exec, resources, days, getJson: (u) => fetchJson(u), log: (l) => console.log(l) });

const lines = [
  `### Backfill lịch sử ${dryRun ? "(dry-run, không ghi DB)" : ""}`,
  "",
  "| resource | từ | đến | gọi nguồn | có dữ liệu | đã có sẵn | thiếu | ghi mới | ngày sớm nhất |",
  "|---|---|---|---|---|---|---|---|---|",
  ...reports.map((r) => `| ${r.resource} | ${r.from} | ${r.to} | ${r.requested} | ${r.ok} | ${r.skipped} | ${r.missing.length} | ${r.written} | ${r.firstDay ?? "—"} |`),
  "",
  ...reports.filter((r) => r.missing.length).map((r) => `- ${r.resource} thiếu: ${r.missing.slice(0, 40).join(", ")}${r.missing.length > 40 ? ` … (+${r.missing.length - 40})` : ""}`),
  `- Thời gian: ${Math.round((Date.now() - started) / 1000)} giây`,
];
console.log(lines.join("\n"));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}\n`);
// Annotation (doc duoc qua API check-runs, khong can tai log)
if (process.env.GITHUB_ACTIONS) {
  for (const r of reports) {
    console.log(`::notice title=Backfill ${r.resource}::${r.from} → ${r.to} · gọi ${r.requested} · có ${r.ok} · sẵn ${r.skipped} · thiếu ${r.missing.length} · ghi mới ${r.written} · sớm nhất ${r.firstDay ?? "—"}`);
  }
}
// Nguon chet hoan toan (0 ngay co du lieu trong khi da goi) -> exit 1 de workflow bao do
if (reports.some((r) => r.requested > 0 && r.ok === 0)) process.exitCode = 1;
