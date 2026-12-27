// Waitlist - phan DB (SqlExecutor). Tach khoi lib/waitlist.js de bundle client (form) khong keo theo SQL.
import { isTestEmail, WAITLIST_SOURCES } from "./waitlist";

export const WAITLIST_SCHEMA = Object.freeze([
  `CREATE TABLE IF NOT EXISTS waitlist (
    email TEXT NOT NULL,
    source TEXT NOT NULL,
    plan TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (email, source)
  )`,
]);

const ready = new WeakMap();
export function ensureWaitlistSchema(exec) {
  let p = ready.get(exec);
  if (!p) {
    p = exec.batch(WAITLIST_SCHEMA.map((sql) => ({ sql, args: [] })), "write").catch((err) => {
      ready.delete(exec);
      throw err;
    });
    ready.set(exec, p);
  }
  return p;
}

const rowsOf = async (exec, sql, args = []) => Array.from((await exec.execute({ sql, args })).rows);

/** Ghi / cap nhat 1 dang ky (email + nguon la khoa). -> { created } (false = da co, chi doi goi). */
export async function joinWaitlist(exec, { email, source, plan }, now = Date.now()) {
  await ensureWaitlistSchema(exec);
  const existed = (await rowsOf(exec, "SELECT 1 AS x FROM waitlist WHERE email = ? AND source = ?", [email, source])).length > 0;
  await exec.execute({
    sql: "INSERT INTO waitlist (email, source, plan, created_at, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (email, source) DO UPDATE SET plan = excluded.plan, updated_at = excluded.updated_at",
    args: [email, source, plan, now, now],
  });
  return { created: !existed };
}

/** Go email khoi waitlist (1 nguon, hoac moi nguon khi source rong). -> so dong da xoa. */
export async function leaveWaitlist(exec, email, source) {
  await ensureWaitlistSchema(exec);
  const r = source
    ? await exec.execute({ sql: "DELETE FROM waitlist WHERE email = ? AND source = ?", args: [email, source] })
    : await exec.execute({ sql: "DELETE FROM waitlist WHERE email = ?", args: [email] });
  return Number(r.rowsAffected || 0);
}

/**
 * Thong ke: so dang ky theo nguon x goi (KHONG tra email). Email kiem thu (smoke test) dem rieng o `test`.
 * -> { total, test, sources: [{ source, label, n, plans: [{ plan, label, n }] }] }
 */
export async function waitlistStats(exec) {
  await ensureWaitlistSchema(exec);
  const rows = await rowsOf(exec, "SELECT email, source, plan FROM waitlist");
  const count = new Map();
  let test = 0;
  for (const r of rows) {
    if (isTestEmail(r.email)) { test += 1; continue; }
    const k = `${r.source}\u0000${r.plan}`;
    count.set(k, (count.get(k) || 0) + 1);
  }
  const sources = Object.entries(WAITLIST_SOURCES).map(([source, def]) => {
    const plans = def.plans.map((p) => ({ plan: p.id, label: p.label, n: count.get(`${source}\u0000${p.id}`) || 0 }));
    return { source, label: def.label, n: plans.reduce((s, p) => s + p.n, 0), plans };
  });
  return { total: sources.reduce((s, x) => s + x.n, 0), test, sources };
}
