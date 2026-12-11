// Load test tang du lieu (spec v5 Phase 0.2 + 1.6): ban N request DONG THOI vao 1 trang/route cua ban build local
// (`next start`) roi doc bo dem request toi nguon -> "N luot xem -> bao nhieu request nguon". Khong can thu vien.
//
//   node scripts/loadtest-data.ts --base http://127.0.0.1:3100 --path /gia-vang -n 100 --counter /tmp/source-hits [--max-source 2]
//   (--header "x-requested-with: AutoTF-Dashboard" cho route API chi nhan request tu trinh duyet cua site)
//
// Bo dem: moi tien trinh may chu ghi `<counter>.<pid>.json` = { counts: { host: so lan }, total, rounds? }.
//   - lib/data/fetcher.ts tu ghi khi co ENV DATA_COUNTER_FILE (bien dem module-level trong adapter, Phase 1).
//   - Ban build cu (baseline, chua co lib/data) -> dem bang preload ngoai (NODE_OPTIONS=--import <count-fetch.mjs>).
// Script lay tong TRUOC va SAU loat request (cho 1,5 giay de bo dem ghi xong) -> in phan chenh lech.
import { readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";

type Counter = { counts: Record<string, number>; total: number; rounds?: Record<string, number> };

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

/** Cong don moi file `<prefix>.<pid>.json` (next start co the chay nhieu tien trinh). */
function readCounters(prefix: string): Counter {
  const dir = dirname(prefix);
  const base = basename(prefix);
  const sum: Counter = { counts: {}, total: 0, rounds: {} };
  let files: string[] = [];
  try {
    files = readdirSync(dir).filter((f) => f.startsWith(`${base}.`) && f.endsWith(".json"));
  } catch {
    return sum;
  }
  for (const f of files) {
    try {
      const c = JSON.parse(readFileSync(join(dir, f), "utf8")) as Partial<Counter>;
      for (const [k, v] of Object.entries(c.counts || {})) sum.counts[k] = (sum.counts[k] || 0) + v;
      for (const [k, v] of Object.entries(c.rounds || {})) sum.rounds![k] = (sum.rounds![k] || 0) + v;
      sum.total += c.total || 0;
    } catch {
      // file dang ghi do -> bo qua lan doc nay
    }
  }
  return sum;
}

function diff(a: Record<string, number> = {}, b: Record<string, number> = {}): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const d = (b[k] || 0) - (a[k] || 0);
    if (d) out[k] = d;
  }
  return out;
}

const base = arg("base", "http://127.0.0.1:3100");
const path = arg("path", "/gia-vang");
const n = Number(arg("n", "100"));
const counter = arg("counter", "/tmp/source-hits");
const extra = arg("header", ""); // vd "x-requested-with: AutoTF-Dashboard" (header ma trinh duyet cua site gui kem)
// UA kieu trinh duyet: middleware chan UA script (curl, undici...) tren /api/*
const headers: Record<string, string> = { "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) diejj-loadtest/1.0" };
if (extra.includes(":")) headers[extra.slice(0, extra.indexOf(":")).trim()] = extra.slice(extra.indexOf(":") + 1).trim();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const before = readCounters(counter);
const t0 = performance.now();
const results = await Promise.all(
  Array.from({ length: n }, async () => {
    const s = performance.now();
    try {
      const res = await fetch(`${base}${path}`, { headers: { ...headers, "X-Forwarded-For": `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` } });
      await res.arrayBuffer();
      return { status: res.status, ms: performance.now() - s, src: res.headers.get("x-data-source") || "" };
    } catch {
      return { status: 0, ms: performance.now() - s, src: "" };
    }
  }),
);
const wall = performance.now() - t0;
await sleep(1500);
const after = readCounters(counter);

const statuses: Record<string, number> = {};
const sources: Record<string, number> = {};
for (const r of results) {
  statuses[r.status] = (statuses[r.status] || 0) + 1;
  if (r.src) sources[r.src] = (sources[r.src] || 0) + 1;
}
const ms = results.map((r) => r.ms).sort((a, b) => a - b);
const pct = (p: number) => Math.round(ms[Math.min(ms.length - 1, Math.floor((p / 100) * ms.length))]);
const byHost = diff(before.counts, after.counts);
const rounds = diff(before.rounds, after.rounds);
const report = {
  url: `${base}${path}`,
  concurrent: n,
  statuses,
  dataSourceHeader: sources,
  latencyMs: { p50: pct(50), p95: pct(95), max: Math.round(ms[ms.length - 1]), wall: Math.round(wall) },
  sourceRequests: { total: after.total - before.total, byHost },
  adapterRounds: rounds,
};
console.log(JSON.stringify(report, null, 2));
const limit = Number(arg("max-source", "0"));
if (limit > 0) {
  const worst = Math.max(0, ...Object.values(byHost));
  console.log(worst <= limit ? `PASS: moi nguon <= ${limit} request (cao nhat ${worst})` : `FAIL: co nguon ${worst} request > ${limit}`);
  if (worst > limit) process.exitCode = 1;
}
