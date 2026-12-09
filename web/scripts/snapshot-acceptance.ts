// Nghiem thu Phase 2.7 (spec v5) tren 1 server dang chay + DB that (Turso hoac ban gia lap Hrana):
//   1. CRON_SECRET sai -> 401 va so dong DB KHONG doi.
//   2. Goi /api/cron/snapshot 3 lan voi token dung -> count(*) KHONG tang sau lan 2.
//   3. /api/data/history range=30d tra DUNG so ngay dang co trong DB (khong noi suy / fill 0), ngay tang dan, gia tri > 0.
//
//   cd web && TURSO_DATABASE_URL=... TURSO_AUTH_TOKEN=... \
//     node --no-warnings --import ./tests/register.mjs scripts/snapshot-acceptance.ts http://localhost:3000 <cron-token>
import { appendFileSync } from "node:fs";
import { createClient } from "@libsql/client/web";
import { addDays, vnDay } from "../lib/data/snapshot";

const [base = "http://localhost:3000", token = process.env.CRON_SECRET ?? ""] = process.argv.slice(2);
const url = process.env.TURSO_DATABASE_URL?.trim();
const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
if (!url || !authToken || !token) {
  console.error("Cần TURSO_DATABASE_URL, TURSO_AUTH_TOKEN và token cron (tham số 2 hoặc CRON_SECRET).");
  process.exit(2);
}
const db = createClient({ url, authToken });
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

async function count(where = "", args: (string | number)[] = []): Promise<number> {
  try {
    const r = await db.execute({ sql: `SELECT COUNT(*) AS n FROM data_snapshot ${where}`, args });
    return Number(r.rows[0]?.n ?? 0);
  } catch (err) {
    if (/no such table/i.test(String(err))) return 0;
    throw err;
  }
}

async function cron(bearer: string): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await fetch(`${base}/api/cron/snapshot`, { headers: { Authorization: `Bearer ${bearer}`, "User-Agent": UA }, signal: AbortSignal.timeout(60_000) });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, body };
}

const checks: { name: string; ok: boolean; detail: string }[] = [];
const check = (name: string, ok: boolean, detail: string) => {
  checks.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name} – ${detail}`);
};

// 1. Token sai
const before = await count();
const bad = await cron(`wrong-${token.slice(0, 4)}-token`);
const afterBad = await count();
check("Token sai → 401, không ghi", bad.status === 401 && afterBad === before, `HTTP ${bad.status}, dòng ${before} → ${afterBad}`);

// 2. 3 lan chay
const counts: number[] = [];
const runs: string[] = [];
for (let i = 1; i <= 3; i++) {
  const r = await cron(token);
  counts.push(await count());
  const per = Array.isArray(r.body.results)
    ? (r.body.results as { resource: string; status: string; written: number }[]).map((x) => `${x.resource}:${x.status}/${x.written}`).join(" ")
    : String(r.body.error ?? "");
  runs.push(`lần ${i}: HTTP ${r.status} ok=${String(r.body.ok)} items=${String(r.body.items)} ms=${String(r.body.ms)} [${per}] → ${counts[i - 1]} dòng`);
  console.log(runs.at(-1));
  if (r.status !== 200 || r.body.ok !== true) check(`Cron lần ${i} chạy được`, false, runs.at(-1) ?? "");
}
check("3 lần chạy: count(*) không tăng sau lần 2", counts.length === 3 && counts[0] > 0 && counts[2] === counts[1], `dòng: trước ${before} · ${counts.join(" → ")}`);

// 3. History 30d = dung so ngay trong DB
const from = addDays(vnDay(Date.now()), -29);
for (const [resource, item] of [["gold", "pnj-sjc"], ["fx", "USD"], ["interest", "vietinbank-12m"]] as const) {
  const res = await fetch(`${base}/api/data/history?resource=${resource}&item=${item}&range=30d`, {
    headers: { "User-Agent": UA, "x-requested-with": "AutoTF-Dashboard" },
    signal: AbortSignal.timeout(30_000),
  });
  const points = (await res.json().catch(() => null)) as { date: string; value: number; unit: string }[] | null;
  const expected = await count("WHERE resource = ? AND item_key = ? AND captured_day >= ? AND value_num IS NOT NULL", [resource, item, from]);
  const dates = Array.isArray(points) ? points.map((p) => p.date) : [];
  const sorted = dates.every((d, i) => i === 0 || d > dates[i - 1]);
  const positive = Array.isArray(points) && points.every((p) => Number.isFinite(p.value) && p.value > 0);
  check(
    `History 30d ${resource}/${item} = số ngày thật trong DB`,
    res.status === 200 && Array.isArray(points) && points.length === expected && sorted && positive,
    `HTTP ${res.status}, API ${dates.length} ngày, DB ${expected} ngày${dates.length ? ` (${dates[0]} → ${dates.at(-1)})` : ""}, cache "${res.headers.get("cache-control") ?? ""}"`,
  );
}

// Thong ke DB theo resource (cho thay ca phan backfill)
const stats = await db.execute({
  sql: "SELECT resource, COUNT(*) AS n, COUNT(DISTINCT captured_day) AS days, MIN(captured_day) AS first, MAX(captured_day) AS last FROM data_snapshot GROUP BY resource ORDER BY resource",
  args: [],
});
const statLines = Array.from(stats.rows, (r) => `${String(r.resource)}: ${Number(r.n)} dòng · ${Number(r.days)} ngày · ${String(r.first)} → ${String(r.last)}`);
for (const l of statLines) console.log(`DB ${l}`);

const md = [
  "### Nghiệm thu Phase 2.7 – cron snapshot / history",
  "",
  ...runs.map((r) => `- ${r}`),
  "",
  "| Kiểm tra | Kết quả | Chi tiết |",
  "|---|---|---|",
  ...checks.map((c) => `| ${c.name} | ${c.ok ? "PASS" : "FAIL"} | ${c.detail.replace(/\|/g, "\\|")} |`),
  "",
  ...statLines.map((l) => `- DB ${l}`),
].join("\n");
console.log(`\n${md}`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${md}\n`);
if (process.env.GITHUB_ACTIONS) {
  for (const r of runs) console.log(`::notice title=Cron::${r}`);
  for (const c of checks) console.log(`::${c.ok ? "notice" : "error"} title=${c.ok ? "PASS" : "FAIL"} ${c.name}::${c.detail}`);
  for (const l of statLines) console.log(`::notice title=DB::${l}`);
}
if (checks.some((c) => !c.ok)) process.exitCode = 1;
