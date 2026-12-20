// Truy van kho lich su (data_snapshot) cho trang luu tru theo ngay - THUAN (SqlExecutor truyen vao, test bang node:sqlite).
// Moi truy van di qua chi muc (resource, captured_day) / (resource, item_key, captured_day) -> Turso chi doc vai dong.
import { ensureSnapshotSchema, type SqlExecutor } from "@/lib/data/snapshot";
import type { SeriesPoint } from "./common";
import type { DaySnap } from "./daily";

export type Res = "gold" | "fx" | "fxbank";
const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const rowsOf = async (exec: SqlExecutor, sql: string, args: (string | number)[]) => Array.from((await exec.execute({ sql, args })).rows) as Record<string, unknown>[];

export async function readDay<T>(exec: SqlExecutor, resource: Res, day: string): Promise<DaySnap<T> | null> {
  await ensureSnapshotSchema(exec);
  const rows = await rowsOf(exec, "SELECT payload, captured_at FROM data_snapshot WHERE resource = ? AND captured_day = ? ORDER BY id", [resource, day]);
  if (!rows.length) return null;
  const items: T[] = [];
  let at = "";
  for (const r of rows) {
    try {
      items.push(JSON.parse(str(r.payload)) as T);
    } catch {
      // dong hong -> bo qua
    }
    const c = str(r.captured_at);
    if (c > at) at = c;
  }
  return items.length ? { day, items, capturedAt: at } : null;
}

export async function neighborDays(exec: SqlExecutor, resource: Res, day: string): Promise<{ prev: string | null; next: string | null }> {
  await ensureSnapshotSchema(exec);
  const [p, n] = await Promise.all([
    rowsOf(exec, "SELECT MAX(captured_day) AS d FROM data_snapshot WHERE resource = ? AND captured_day < ?", [resource, day]),
    rowsOf(exec, "SELECT MIN(captured_day) AS d FROM data_snapshot WHERE resource = ? AND captured_day > ?", [resource, day]),
  ]);
  return { prev: str(p[0]?.d) || null, next: str(n[0]?.d) || null };
}

export async function readRange(exec: SqlExecutor, resource: Res, item: string, from: string, to: string): Promise<SeriesPoint[]> {
  await ensureSnapshotSchema(exec);
  const rows = await rowsOf(exec, "SELECT captured_day, value_num FROM data_snapshot WHERE resource = ? AND item_key = ? AND captured_day >= ? AND captured_day <= ? AND value_num IS NOT NULL ORDER BY captured_day", [resource, item, from, to]);
  return rows.map((r) => ({ date: str(r.captured_day), value: Number(r.value_num) })).filter((p) => Number.isFinite(p.value) && p.value > 0);
}

export async function listDays(exec: SqlExecutor, resource: Res, limit = 4000): Promise<string[]> {
  await ensureSnapshotSchema(exec);
  const rows = await rowsOf(exec, "SELECT DISTINCT captured_day AS d FROM data_snapshot WHERE resource = ? ORDER BY captured_day DESC LIMIT ?", [resource, limit]);
  return rows.map((r) => str(r.d)).filter(Boolean);
}

