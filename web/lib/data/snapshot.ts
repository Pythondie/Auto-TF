// Kho lich su (spec v5 Phase 2.2-2.3): bang data_snapshot tren Turso (libSQL = SQLite).
// Bien the SQLite dung theo spec: bo cot `generated always`, captured_day (ngay gio Viet Nam, YYYY-MM-DD) tinh o code.
// 1 dong / item / ngay: upsert ON CONFLICT (resource, item_key, captured_day) -> cron chay nhieu lan / ngay van chi giu
// ban CUOI cung trong ngay, chay lai cung phut khong tao dong moi (idempotent).
// Module thuan: nhan SqlExecutor tu ngoai (Turso o server, node:sqlite trong kiem thu) -> khong import server.
import { GOLD_SOURCES } from "./adapters/gold";
import type { FxBankItem, FxItem, GoldItem, InterestItem, Resource, ResourceData, Snapshot } from "./types";

export type SqlValue = string | number | null;
export interface SqlStatement {
  sql: string;
  args: SqlValue[];
}
export interface SqlResult {
  rows: ArrayLike<Record<string, unknown>>;
  rowsAffected?: number;
}
/** Tap con cua @libsql/client (execute + batch) - du de ghi / doc lich su. */
export interface SqlExecutor {
  execute(stmt: SqlStatement): Promise<SqlResult>;
  batch(stmts: SqlStatement[], mode: "write" | "read"): Promise<SqlResult[]>;
}

export const RESOURCES: readonly Resource[] = ["gold", "fx", "interest", "fxbank"];

/**
 * Schema (SQLite). Them 1 chi muc (resource, captured_at) ngoai 2 chi muc cua spec: doc "ban moi nhat" lam last-good
 * chi cham ~1 dong thay vi quet ca resource (Turso tinh phi theo SO DONG DOC) - xem docs/data/storage.md.
 */
export const SNAPSHOT_SCHEMA: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS data_snapshot (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    resource TEXT NOT NULL,
    item_key TEXT NOT NULL,
    payload TEXT NOT NULL,
    value_num REAL,
    unit TEXT,
    captured_at TEXT NOT NULL,
    captured_day TEXT NOT NULL
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS data_snapshot_day_uidx ON data_snapshot (resource, item_key, captured_day)",
  "CREATE INDEX IF NOT EXISTS data_snapshot_lookup_idx ON data_snapshot (resource, item_key, captured_at DESC)",
  "CREATE INDEX IF NOT EXISTS data_snapshot_latest_idx ON data_snapshot (resource, captured_at)",
  // Trang luu tru theo ngay (/gia-vang/ngay/..): doc 1 ngay cua 1 resource + danh sach ngay -> khong quet ca bang
  "CREATE INDEX IF NOT EXISTS data_snapshot_day_idx ON data_snapshot (resource, captured_day)",
];

const schemaReady = new WeakMap<SqlExecutor, Promise<unknown>>();

/** CREATE ... IF NOT EXISTS 1 lan / executor (an toan khi goi lai; loi -> lan sau thu lai). */
export function ensureSnapshotSchema(exec: SqlExecutor): Promise<unknown> {
  let p = schemaReady.get(exec);
  if (!p) {
    p = exec.batch(SNAPSHOT_SCHEMA.map((sql) => ({ sql, args: [] })), "write").catch((err: unknown) => {
      schemaReady.delete(exec);
      throw err;
    });
    schemaReady.set(exec, p);
  }
  return p;
}

const VN_OFFSET_MS = 7 * 3600_000; // Asia/Ho_Chi_Minh: UTC+7, khong co gio mua he

/** Ngay theo gio Viet Nam (YYYY-MM-DD) cua 1 thoi diem. */
export function vnDay(t: string | number): string {
  const ms = typeof t === "number" ? t : Date.parse(t);
  return new Date(ms + VN_OFFSET_MS).toISOString().slice(0, 10);
}

/** Cong / tru ngay tren chuoi YYYY-MM-DD. */
export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
}

export function slug(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Khoa item on dinh, dung trong URL: gold "pnj-sjc" / "world-xau" · fx "USD" · interest "vietinbank-12m" / "agribank-kkh"
 * · fxbank "bidv-USD".
 */
export function itemKey<K extends Resource>(resource: K, item: ResourceData[K][number]): string {
  if (resource === "gold") return slug((item as GoldItem).id);
  if (resource === "fx") return (item as FxItem).code;
  if (resource === "fxbank") return `${(item as FxBankItem).bank}-${(item as FxBankItem).code}`;
  const it = item as InterestItem;
  return `${it.bank}-${it.termMonths === 0 ? "kkh" : `${it.termMonths}m`}`;
}

/**
 * So chinh de ve chart: gold = gia ban · fx = ty gia chuyen khoan Vietcombank (ma VCB khong co -> ty gia trung binh
 * open.er-api) · interest = lai suat %/nam · fxbank = mua chuyen khoan (khong co -> mua tien mat -> ban ra).
 * Khong co so hop le -> null (KHONG fill 0).
 */
export function itemValue<K extends Resource>(resource: K, item: ResourceData[K][number]): { value: number | null; unit: string } {
  const pos = (n: unknown): number | null => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null);
  if (resource === "gold") {
    const g = item as GoldItem;
    return { value: pos(g.sell), unit: g.unit };
  }
  if (resource === "fx") {
    const f = item as FxItem;
    return { value: pos(f.transfer) ?? pos(f.mid) ?? pos(f.sell), unit: "VND" };
  }
  if (resource === "fxbank") {
    const b = item as FxBankItem;
    return { value: pos(b.buyTransfer) ?? pos(b.buyCash) ?? pos(b.sell), unit: "VND" };
  }
  return { value: pos((item as InterestItem).rate), unit: "%/năm" };
}

/** Nguon cua tung dong (khoi phuc `sources` khi doc snapshot tu DB). */
export function sourcesOf<K extends Resource>(resource: K, items: ResourceData[K]): string[] {
  const out: string[] = [];
  for (const raw of items) {
    let s: string;
    if (resource === "gold") {
      const g = raw as GoldItem;
      s = g.brand === "Thế giới" ? GOLD_SOURCES.xau.label : g.brand;
    } else if (resource === "fx") s = (raw as FxItem).source;
    else if (resource === "fxbank") s = (raw as FxBankItem).bankName;
    else s = (raw as InterestItem).bankName;
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}

export interface SnapshotRow {
  resource: Resource;
  item_key: string;
  payload: string;
  value_num: number | null;
  unit: string;
  captured_at: string;
  captured_day: string;
}

/** Snapshot (1 lan lay nguon) -> cac dong DB. captured_at = thoi diem lay tu nguon (fetchedAt), KHONG phai gio ghi. */
export function toRows<K extends Resource>(resource: K, snap: Snapshot<ResourceData[K]>): SnapshotRow[] {
  const at = new Date(snap.fetchedAt).toISOString();
  const day = vnDay(at);
  const rows = new Map<string, SnapshotRow>();
  for (const item of snap.data) {
    const key = itemKey(resource, item);
    const { value, unit } = itemValue(resource, item);
    rows.set(key, { resource, item_key: key, payload: JSON.stringify(item), value_num: value, unit, captured_at: at, captured_day: day });
  }
  return [...rows.values()];
}

/**
 * update: ghi de ban trong ngay (cron - giu ban cuoi ngay). ignore: KHONG ghi de (backfill khong bao gio de len
 * du lieu da chup that).
 */
export function upsertStatements(rows: SnapshotRow[], onConflict: "update" | "ignore"): SqlStatement[] {
  const tail =
    onConflict === "update"
      ? "DO UPDATE SET payload = excluded.payload, value_num = excluded.value_num, unit = excluded.unit, captured_at = excluded.captured_at"
      : "DO NOTHING";
  return rows.map((r) => ({
    sql: `INSERT INTO data_snapshot (resource, item_key, payload, value_num, unit, captured_at, captured_day)
          VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT (resource, item_key, captured_day) ${tail}`,
    args: [r.resource, r.item_key, r.payload, r.value_num, r.unit, r.captured_at, r.captured_day],
  }));
}

/** Ghi 1 snapshot (1 batch = 1 giao dich). Tra so dong thuc su chen / cap nhat. */
export async function writeSnapshot<K extends Resource>(
  exec: SqlExecutor,
  resource: K,
  snap: Snapshot<ResourceData[K]>,
  onConflict: "update" | "ignore",
): Promise<number> {
  const rows = toRows(resource, snap);
  if (!rows.length) return 0;
  await ensureSnapshotSchema(exec);
  const results = await exec.batch(upsertStatements(rows, onConflict), "write");
  return results.reduce((n, r) => n + (r.rowsAffected ?? 0), 0);
}

const str = (v: unknown): string => (typeof v === "string" ? v : v == null ? "" : String(v));

/** Ban moi nhat cua resource trong DB (cac dong co cung captured_at lon nhat = 1 lan chup) hoac null. */
export async function readLatestSnapshot<K extends Resource>(exec: SqlExecutor, resource: K): Promise<Snapshot<ResourceData[K]> | null> {
  await ensureSnapshotSchema(exec);
  const res = await exec.execute({
    sql: `SELECT payload, captured_at FROM data_snapshot
          WHERE resource = ? AND captured_at = (SELECT MAX(captured_at) FROM data_snapshot WHERE resource = ?)
          ORDER BY id`,
    args: [resource, resource],
  });
  const rows = Array.from(res.rows);
  if (!rows.length) return null;
  const data: unknown[] = [];
  for (const r of rows) {
    try {
      data.push(JSON.parse(str(r.payload)) as unknown);
    } catch {
      // dong hong -> bo qua (validSnapshot o last-good kiem lai toan bo)
    }
  }
  const items = data as ResourceData[K];
  return { data: items, fetchedAt: str(rows[0].captured_at), sources: sourcesOf(resource, items) };
}

export interface HistoryPoint {
  date: string; // YYYY-MM-DD (gio Viet Nam)
  value: number;
  unit: string;
}

/** Chuoi theo ngay cua 1 item trong `days` ngay gan nhat (tinh ca hom nay). CHI ngay co du lieu that, khong noi suy. */
export async function readSeries(exec: SqlExecutor, resource: Resource, item: string, days: number, now: number = Date.now()): Promise<HistoryPoint[]> {
  await ensureSnapshotSchema(exec);
  const from = addDays(vnDay(now), -(days - 1));
  const res = await exec.execute({
    sql: `SELECT captured_day, value_num, unit FROM data_snapshot
          WHERE resource = ? AND item_key = ? AND captured_day >= ? AND value_num IS NOT NULL
          ORDER BY captured_day ASC`,
    args: [resource, item, from],
  });
  const out: HistoryPoint[] = [];
  for (const r of Array.from(res.rows)) {
    const value = Number(r.value_num);
    if (Number.isFinite(value) && value > 0) out.push({ date: str(r.captured_day), value, unit: str(r.unit) });
  }
  return out;
}

/** Cat chuoi 365 ngay (Data Cache) theo range ngan hon. */
export function sliceSeries(points: HistoryPoint[], days: number, now: number = Date.now()): HistoryPoint[] {
  const from = addDays(vnDay(now), -(days - 1));
  return points.filter((p) => p.date >= from);
}
