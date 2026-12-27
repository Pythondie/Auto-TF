// Do luong - phan DB (SqlExecutor: Turso o server, node:sqlite khi kiem thu). Tach khoi lib/metrics.js de bundle
// client (TrackBoot) khong keo theo SQL (leak-scan chan "CREATE TABLE" trong .next/static).
import { UTILITIES } from "./metrics";

export const METRIC_SCHEMA = Object.freeze([
  `CREATE TABLE IF NOT EXISTS metric_daily (
    day TEXT NOT NULL,
    name TEXT NOT NULL,
    dim TEXT NOT NULL,
    n INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, name, dim)
  )`,
]);

const ready = new WeakMap();
export function ensureMetricSchema(exec) {
  let p = ready.get(exec);
  if (!p) {
    p = exec.batch(METRIC_SCHEMA.map((sql) => ({ sql, args: [] })), "write").catch((err) => {
      ready.delete(exec);
      throw err;
    });
    ready.set(exec, p);
  }
  return p;
}

/** Ngay theo gio Viet Nam (UTC+7), dang YYYY-MM-DD. */
export const vnDay = (now = Date.now()) => new Date(now + 7 * 3600_000).toISOString().slice(0, 10);

/** Cong don bo dem (1 batch ghi). counts: Map tu aggregate() hoac [[name, dim, n]]. */
export async function recordCounts(exec, counts, now = Date.now()) {
  const entries = counts instanceof Map
    ? [...counts].map(([k, n]) => [...k.split("\u0000"), n])
    : Array.from(counts || []);
  if (!entries.length) return 0;
  await ensureMetricSchema(exec);
  const day = vnDay(now);
  await exec.batch(entries.map(([name, dim, n]) => ({
    sql: "INSERT INTO metric_daily (day, name, dim, n) VALUES (?, ?, ?, ?) ON CONFLICT (day, name, dim) DO UPDATE SET n = n + excluded.n",
    args: [day, String(name), String(dim), Math.max(1, Math.floor(Number(n) || 1))],
  })), "write");
  return entries.length;
}

const rowsOf = async (exec, sql, args = []) => Array.from((await exec.execute({ sql, args })).rows);

/**
 * Bao cao `days` ngay gan nhat (tinh ca hom nay): tong theo loai + nhan, va theo ngay cho "visit" / "pv".
 * -> { from, to, totals: { visit, pv, use, cta, wl }, by: { name: [{ dim, n }] (giam dan) }, daily: [{ day, visit, pv }] }
 */
export async function metricsReport(exec, days = 30, now = Date.now()) {
  await ensureMetricSchema(exec);
  const span = Math.min(366, Math.max(1, Math.floor(Number(days) || 30)));
  const to = vnDay(now);
  const from = vnDay(now - (span - 1) * 86400_000);
  const rows = await rowsOf(exec, "SELECT name, dim, SUM(n) AS n FROM metric_daily WHERE day >= ? AND day <= ? GROUP BY name, dim ORDER BY n DESC", [from, to]);
  const daily = await rowsOf(exec, "SELECT day, name, SUM(n) AS n FROM metric_daily WHERE day >= ? AND day <= ? AND name IN ('visit', 'pv') GROUP BY day, name ORDER BY day", [from, to]);
  const by = {};
  const totals = { visit: 0, pv: 0, use: 0, cta: 0, wl: 0 };
  for (const r of rows) {
    const name = String(r.name);
    const n = Number(r.n) || 0;
    (by[name] ||= []).push({ dim: String(r.dim), n });
    totals[name] = (totals[name] || 0) + n;
  }
  const perDay = new Map();
  for (const r of daily) {
    const d = perDay.get(String(r.day)) || { day: String(r.day), visit: 0, pv: 0 };
    d[String(r.name)] = Number(r.n) || 0;
    perDay.set(d.day, d);
  }
  return { from, to, days: span, totals, by, daily: [...perDay.values()] };
}

/** Bang "luot vao tung tien ich" (dung cho trang /thong-ke va lenh /thongke): tien ich chinh truoc, roi "Khác". */
export function utilityTable(report) {
  const uses = report?.by?.use || [];
  const main = Object.entries(UTILITIES).map(([dim, label]) => ({ dim, label, n: uses.find((u) => u.dim === dim)?.n || 0 }));
  const other = uses.filter((u) => !UTILITIES[u.dim]).reduce((s, u) => s + u.n, 0);
  return [...main, { dim: "*", label: "Tiện ích khác", n: other }];
}
