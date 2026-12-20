// Canh bao gia tra phi (Task 47) - phan THUAN (khong import server): bang, ma cong cu, cu phap lenh, danh gia, goi, don hang.
//   - Mien phi: 1 canh bao dang bat, loai "tren / duoi" (gia cham muc).
//   - Pro: toi da 20 canh bao + loai "bien dong %" (gia lech >= x% so voi luc dat, ban xong tu dat lai moc).
//   - Thanh toan: chuyen khoan VietQR vao TAI KHOAN QUYEN GOP SAN CO (BIDV, lib/donation.js) voi noi dung "ATF <ma don>"
//     (cung dinh dang parseMemo cua lib/payment/provider). Xac nhan: webhook bao so du (tu dong, neu bat) HOAC admin bam nut.
// SqlExecutor truyen tu ngoai (Turso o server, node:sqlite trong kiem thu).
import type { SqlExecutor, SqlValue } from "@/lib/data/snapshot";
import type { FxItem, GoldItem } from "@/lib/data/types";

// ---------------------------------------------------------------- goi
export interface Plan {
  id: "m1" | "y1";
  label: string;
  days: number;
  amount: number; // VND
}

const envInt = (v: string | undefined, def: number, min: number, max: number) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : def;
};

/** Gia doi duoc qua ENV (ALERT_PRICE_MONTH / ALERT_PRICE_YEAR) khong can sua code. */
export function plans(env: Record<string, string | undefined> = process.env): Plan[] {
  return [
    { id: "m1", label: "Pro 30 ngày", days: 30, amount: envInt(env.ALERT_PRICE_MONTH, 29_000, 2_000, 5_000_000) },
    { id: "y1", label: "Pro 365 ngày", days: 365, amount: envInt(env.ALERT_PRICE_YEAR, 199_000, 2_000, 50_000_000) },
  ];
}

export const FREE_LIMIT = 1;
export const PRO_LIMIT = 20;
export const ORDER_TTL_MS = 3 * 86400_000; // don chua tra sau 3 ngay -> het han
export const DAY_MS = 86400_000;

// ---------------------------------------------------------------- cong cu theo doi
export interface Instrument {
  key: string; // "sjc" | "nhan" | "xau" | "usd"...
  label: string;
  unit: "VND/lượng" | "USD/oz" | "VND";
}

const GOLD: Record<string, { label: string; unit: Instrument["unit"]; pick: (g: GoldItem[]) => GoldItem | undefined }> = {
  sjc: { label: "Vàng miếng SJC (giá bán)", unit: "VND/lượng", pick: (g) => g.find((x) => x.id === "pnj:SJC") ?? g.find((x) => x.id.startsWith("sjc:") && /1\s*L|miếng/i.test(x.name)) },
  nhan: { label: "Nhẫn trơn 999.9 (giá bán)", unit: "VND/lượng", pick: (g) => g.find((x) => x.id === "pnj:N24K") },
  xau: { label: "Vàng thế giới XAU", unit: "USD/oz", pick: (g) => g.find((x) => x.id === "world:XAU") },
};

/** Ma nguoi dung go -> cong cu. Ngoai te: ma ISO 3 chu co trong bang Vietcombank (gia ban). */
export function instrumentOf(raw: string, fxCodes: readonly string[] = []): Instrument | null {
  const k = String(raw || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
  const alias: Record<string, string> = { vang: "sjc", "vang-mieng": "sjc", mieng: "sjc", "nhan-tron": "nhan", "the-gioi": "xau", thegioi: "xau", do: "usd", "do-la": "usd", dola: "usd" };
  const key = alias[k] ?? k;
  if (GOLD[key]) return { key, label: GOLD[key].label, unit: GOLD[key].unit };
  if (/^[a-z]{3}$/.test(key) && fxCodes.includes(key.toUpperCase())) return { key, label: `${key.toUpperCase()}/VND (Vietcombank bán)`, unit: "VND" };
  return null;
}

/** Gia hien tai cua 1 cong cu tu du lieu cache. Khong co / khong hop le -> null (KHONG doan). */
export function currentValue(key: string, gold: GoldItem[] | undefined, fx: FxItem[] | undefined): number | null {
  const ok = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;
  if (GOLD[key]) {
    const it = GOLD[key].pick(gold ?? []);
    return it && ok(it.sell) ? it.sell : null;
  }
  const f = (fx ?? []).find((x) => x.code === key.toUpperCase());
  if (!f) return null;
  return ok(f.sell) ? f.sell : ok(f.mid) ? f.mid : null;
}

// ---------------------------------------------------------------- dinh dang
const vi = (n: number, d = 0) => n.toLocaleString("vi-VN", { maximumFractionDigits: d, minimumFractionDigits: 0 });
export function fmtValue(unit: Instrument["unit"], v: number): string {
  if (unit === "VND/lượng") return `${vi(v / 1e6, 2)} triệu/lượng`;
  if (unit === "USD/oz") return `${vi(v, 2)} USD/oz`;
  return `${vi(v, v < 1000 ? 2 : 0)} đ`;
}
export const fmtVnd = (n: number) => `${vi(n)}đ`;

// ---------------------------------------------------------------- cu phap lenh
export type Kind = "above" | "below" | "move";

export type ParseResult =
  | { ok: true; instrument: Instrument; kind: Kind; target: number }
  | { ok: false; error: string };

const ABOVE = new Set(["tren", ">", ">=", "len", "vuot", "cao", "above"]);
const BELOW = new Set(["duoi", "<", "<=", "xuong", "thap", "below"]);

/**
 * "/canhbao sjc tren 140" · "/canhbao usd duoi 25.900" · "/canhbao xau > 3800" · "/canhbao sjc 1%" (Pro).
 * Vang VND: so < 1000 hieu la TRIEU/luong (140 -> 140.000.000). Dau "." / "," ngan cach hang nghin hoac thap phan deu nhan.
 */
export function parseAlert(args: string, fxCodes: readonly string[]): ParseResult {
  const parts = String(args || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d")
    .replace(/([<>]=?)/g, " $1 ").split(/\s+/).filter(Boolean);
  if (parts.length < 2) return { ok: false, error: "Thiếu tham số." };
  const ins = instrumentOf(parts[0], fxCodes);
  if (!ins) return { ok: false, error: `Không biết mã “${parts[0].slice(0, 12)}”. Dùng: sjc, nhan, xau hoặc mã ngoại tệ (usd, eur, jpy…).` };
  let kind: Kind;
  let numRaw: string;
  if (parts.length === 2 && /%$/.test(parts[1])) {
    kind = "move";
    numRaw = parts[1].slice(0, -1);
  } else {
    const dir = parts[1];
    if (ABOVE.has(dir)) kind = "above";
    else if (BELOW.has(dir)) kind = "below";
    else return { ok: false, error: "Chiều phải là “trên” hoặc “dưới” (hoặc > / <)." };
    numRaw = parts[2] ?? "";
  }
  const n = parseNumber(numRaw);
  if (n === null) return { ok: false, error: "Số không hợp lệ." };
  if (kind === "move") {
    if (n < 0.1 || n > 50) return { ok: false, error: "Biến động % phải từ 0,1 đến 50." };
    return { ok: true, instrument: ins, kind, target: n };
  }
  const target = ins.unit === "VND/lượng" && n < 1000 ? Math.round(n * 1e6) : n;
  if (!(target > 0) || target > 1e12) return { ok: false, error: "Số không hợp lệ." };
  return { ok: true, instrument: ins, kind, target };
}

/** "25.900" / "25,900" / "140,5" / "140.5" / "1%" -> so. Nhieu dau cung loai -> hang nghin; tron 2 loai -> dau cuoi la thap phan. */
export function parseNumber(raw: string): number | null {
  let s = String(raw || "").trim().replace(/%$/, "");
  if (!/^\d[\d.,]*$/.test(s)) return null;
  const seps = s.match(/[.,]/g) ?? [];
  if (new Set(seps).size > 1) {
    const dec = seps[seps.length - 1]; // tron "." va "," -> dau cuoi la thap phan ("4.000,5" -> 4000.5)
    const i = s.lastIndexOf(dec);
    s = `${s.slice(0, i).replace(/[.,]/g, "")}.${s.slice(i + 1)}`;
  } else if (seps.length > 1) s = s.replace(/[.,]/g, "");
  else if (seps.length === 1) {
    const [a, b] = s.split(/[.,]/);
    s = b.length === 3 && a.length <= 3 && a !== "0" ? a + b : `${a}.${b}`; // "25.900" -> 25900; "140,5" -> 140.5
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Dieu kien ban canh bao. move: |gia - moc| / moc >= target%. */
export function shouldFire(kind: Kind, target: number, base: number | null, value: number): boolean {
  if (kind === "above") return value >= target;
  if (kind === "below") return value <= target;
  return base !== null && base > 0 && (Math.abs(value - base) / base) * 100 >= target;
}

// ---------------------------------------------------------------- DB
export const ALERT_SCHEMA: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS alert_user (
    chat_id TEXT PRIMARY KEY,
    plan_until INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    remind_at INTEGER,
    expired_notice_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS price_alert (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id TEXT NOT NULL,
    instrument TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('above', 'below', 'move')),
    target REAL NOT NULL,
    base REAL,
    status TEXT NOT NULL CHECK (status IN ('active', 'fired', 'deleted', 'paused')),
    created_at INTEGER NOT NULL,
    fired_at INTEGER,
    fired_value REAL,
    fire_count INTEGER NOT NULL DEFAULT 0
  )`,
  "CREATE INDEX IF NOT EXISTS price_alert_active_idx ON price_alert (status, instrument)",
  "CREATE INDEX IF NOT EXISTS price_alert_chat_idx ON price_alert (chat_id, status)",
  `CREATE TABLE IF NOT EXISTS pro_order (
    id TEXT PRIMARY KEY,
    chat_id TEXT NOT NULL,
    plan TEXT NOT NULL,
    days INTEGER NOT NULL,
    amount INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'cancelled')),
    created_at INTEGER NOT NULL,
    paid_at INTEGER,
    paid_by TEXT,
    paid_amount INTEGER,
    claimed_at INTEGER
  )`,
  "CREATE INDEX IF NOT EXISTS pro_order_chat_idx ON pro_order (chat_id, status)",
];

const ready = new WeakMap<SqlExecutor, Promise<unknown>>();
export function ensureAlertSchema(exec: SqlExecutor): Promise<unknown> {
  let p = ready.get(exec);
  if (!p) {
    p = exec.batch(ALERT_SCHEMA.map((sql) => ({ sql, args: [] })), "write").catch((err: unknown) => {
      ready.delete(exec);
      throw err;
    });
    ready.set(exec, p);
  }
  return p;
}

const rows = async (exec: SqlExecutor, sql: string, args: SqlValue[] = []) => Array.from((await exec.execute({ sql, args })).rows) as Record<string, unknown>[];
const nnum = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export interface Alert {
  id: number;
  chatId: string;
  instrument: string;
  kind: Kind;
  target: number;
  base: number | null;
  status: string;
  createdAt: number;
  fireCount: number;
}
const toAlert = (r: Record<string, unknown>): Alert => ({
  id: Number(r.id), chatId: String(r.chat_id), instrument: String(r.instrument), kind: String(r.kind) as Kind,
  target: Number(r.target), base: nnum(r.base), status: String(r.status), createdAt: Number(r.created_at), fireCount: Number(r.fire_count ?? 0),
});

export async function planUntil(exec: SqlExecutor, chatId: string): Promise<number> {
  await ensureAlertSchema(exec);
  const r = (await rows(exec, "SELECT plan_until FROM alert_user WHERE chat_id = ?", [chatId]))[0];
  return r ? Number(r.plan_until) : 0;
}
export const isPro = (until: number, now: number) => until > now;

export async function listAlerts(exec: SqlExecutor, chatId: string): Promise<Alert[]> {
  await ensureAlertSchema(exec);
  return (await rows(exec, "SELECT * FROM price_alert WHERE chat_id = ? AND status IN ('active', 'paused') ORDER BY id", [chatId])).map(toAlert);
}

export type AddResult = { ok: true; alert: Alert } | { ok: false; reason: "limit" | "pro-only"; limit: number };

/** Them canh bao theo goi hien tai. base = gia luc dat (dung cho loai % va de hien chenh lech). */
export async function addAlert(exec: SqlExecutor, chatId: string, p: { instrument: string; kind: Kind; target: number }, base: number | null, now: number): Promise<AddResult> {
  await ensureAlertSchema(exec);
  const pro = isPro(await planUntil(exec, chatId), now);
  if (p.kind === "move" && !pro) return { ok: false, reason: "pro-only", limit: FREE_LIMIT };
  const limit = pro ? PRO_LIMIT : FREE_LIMIT;
  const n = Number((await rows(exec, "SELECT COUNT(*) AS n FROM price_alert WHERE chat_id = ? AND status = 'active'", [chatId]))[0]?.n ?? 0);
  if (n >= limit) return { ok: false, reason: "limit", limit };
  await exec.execute({ sql: "INSERT OR IGNORE INTO alert_user (chat_id, plan_until, created_at) VALUES (?, 0, ?)", args: [chatId, now] });
  await exec.execute({
    sql: "INSERT INTO price_alert (chat_id, instrument, kind, target, base, status, created_at) VALUES (?, ?, ?, ?, ?, 'active', ?)",
    args: [chatId, p.instrument, p.kind, p.target, base, now],
  });
  const a = (await rows(exec, "SELECT * FROM price_alert WHERE chat_id = ? ORDER BY id DESC LIMIT 1", [chatId]))[0];
  return { ok: true, alert: toAlert(a) };
}

/** Xoa theo id - chi canh bao cua chinh nguoi do. */
export async function deleteAlert(exec: SqlExecutor, chatId: string, id: number): Promise<boolean> {
  await ensureAlertSchema(exec);
  const r = await exec.execute({ sql: "UPDATE price_alert SET status = 'deleted' WHERE id = ? AND chat_id = ? AND status IN ('active', 'paused')", args: [id, chatId] });
  return (r.rowsAffected ?? 0) === 1;
}

export async function activeAlerts(exec: SqlExecutor): Promise<Alert[]> {
  await ensureAlertSchema(exec);
  return (await rows(exec, "SELECT * FROM price_alert WHERE status = 'active' ORDER BY id LIMIT 5000")).map(toAlert);
}

/**
 * Giu cho "da ban" TRUOC khi gui (2 cron chong nhau van chi 1 tin): UPDATE co dieu kien.
 * above / below: chuyen 'fired' (mot lan). move: van 'active', dat lai moc = gia vua ban.
 */
export async function claimFire(exec: SqlExecutor, a: Alert, value: number, now: number): Promise<boolean> {
  const r = a.kind === "move"
    ? await exec.execute({ sql: "UPDATE price_alert SET base = ?, fired_at = ?, fired_value = ?, fire_count = fire_count + 1 WHERE id = ? AND status = 'active' AND base IS ?", args: [value, now, value, a.id, a.base] })
    : await exec.execute({ sql: "UPDATE price_alert SET status = 'fired', fired_at = ?, fired_value = ?, fire_count = fire_count + 1 WHERE id = ? AND status = 'active'", args: [now, value, a.id] });
  return (r.rowsAffected ?? 0) === 1;
}

// ---------------------------------------------------------------- don hang Pro
const CODE_ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // khop ORDER_RE [A-Z2-9] (bo I, O, 0, 1 de khong doc nham)
export function newOrderId(): string {
  const b = new Uint8Array(8);
  globalThis.crypto.getRandomValues(b);
  return Array.from(b, (x) => CODE_ABC[x % CODE_ABC.length]).join("");
}
export const ORDER_ID_RE = /^[A-Z2-9]{8}$/;
export const memoOf = (orderId: string) => `ATF ${orderId}`;

export interface Order {
  id: string;
  chatId: string;
  plan: string;
  days: number;
  amount: number;
  status: "pending" | "paid" | "cancelled";
  createdAt: number;
  paidAt: number | null;
  claimedAt: number | null;
}
const toOrder = (r: Record<string, unknown>): Order => ({
  id: String(r.id), chatId: String(r.chat_id), plan: String(r.plan), days: Number(r.days), amount: Number(r.amount),
  status: String(r.status) as Order["status"], createdAt: Number(r.created_at), paidAt: nnum(r.paid_at), claimedAt: nnum(r.claimed_at),
});

/** Tao don moi; don cung goi con 'pending' chua het han -> dung lai (khong sinh nhieu ma cho 1 nguoi). */
export async function createOrder(exec: SqlExecutor, chatId: string, plan: Plan, now: number): Promise<Order> {
  await ensureAlertSchema(exec);
  const cur = (await rows(exec, "SELECT * FROM pro_order WHERE chat_id = ? AND plan = ? AND status = 'pending' AND created_at > ? ORDER BY created_at DESC LIMIT 1", [chatId, plan.id, now - ORDER_TTL_MS]))[0];
  if (cur && Number(cur.amount) === plan.amount) return toOrder(cur);
  for (let i = 0; i < 5; i += 1) {
    const id = newOrderId();
    const r = await exec.execute({
      sql: "INSERT OR IGNORE INTO pro_order (id, chat_id, plan, days, amount, status, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?)",
      args: [id, chatId, plan.id, plan.days, plan.amount, now],
    });
    if ((r.rowsAffected ?? 0) === 1) return { id, chatId, plan: plan.id, days: plan.days, amount: plan.amount, status: "pending", createdAt: now, paidAt: null, claimedAt: null };
  }
  throw new Error("không tạo được mã đơn");
}

export async function getOrder(exec: SqlExecutor, id: string): Promise<Order | null> {
  if (!ORDER_ID_RE.test(id)) return null;
  await ensureAlertSchema(exec);
  const r = (await rows(exec, "SELECT * FROM pro_order WHERE id = ?", [id]))[0];
  return r ? toOrder(r) : null;
}

/** Danh dau "nguoi dung bao da chuyen" (chong bam lien tuc: 10 phut / lan). true = can bao admin. */
export async function claimNotify(exec: SqlExecutor, id: string, now: number): Promise<boolean> {
  const r = await exec.execute({ sql: "UPDATE pro_order SET claimed_at = ? WHERE id = ? AND status = 'pending' AND (claimed_at IS NULL OR claimed_at < ?)", args: [now, id, now - 10 * 60_000] });
  return (r.rowsAffected ?? 0) === 1;
}

export type FulfillResult =
  | { ok: true; order: Order; planUntil: number }
  | { ok: false; reason: "not-found" | "already" | "cancelled" | "underpaid" | "expired"; order?: Order };

/**
 * Ghi nhan thanh toan (webhook tu dong hoac admin bam). Idempotent: chi 1 lan chuyen 'pending' -> 'paid' (UPDATE co dieu kien).
 * Gia han: plan_until = max(bay gio, han cu) + so ngay cua goi.
 * amount = so tien thuc nhan (webhook); thieu so voi don -> 'underpaid' (khong kich hoat, bao admin xu ly tay).
 * Don qua han van nhan neu tien da vao (nguoi dung da chuyen that) - chi tu choi khi admin tu xac nhan don qua han 30 ngay.
 */
export async function fulfillOrder(exec: SqlExecutor, id: string, by: string, now: number, amount?: number): Promise<FulfillResult> {
  const o = await getOrder(exec, id);
  if (!o) return { ok: false, reason: "not-found" };
  if (o.status === "paid") return { ok: false, reason: "already", order: o };
  if (o.status === "cancelled") return { ok: false, reason: "cancelled", order: o };
  if (amount !== undefined && amount < o.amount) return { ok: false, reason: "underpaid", order: o };
  if (amount === undefined && now - o.createdAt > 30 * DAY_MS) return { ok: false, reason: "expired", order: o };
  const r = await exec.execute({
    sql: "UPDATE pro_order SET status = 'paid', paid_at = ?, paid_by = ?, paid_amount = ? WHERE id = ? AND status = 'pending'",
    args: [now, by.slice(0, 80), amount ?? o.amount, id],
  });
  if ((r.rowsAffected ?? 0) !== 1) return { ok: false, reason: "already", order: o };
  const until = await extendPlan(exec, o.chatId, o.days, now);
  return { ok: true, order: { ...o, status: "paid", paidAt: now }, planUntil: until };
}

/** Cong them ngay Pro (admin cap tay / don da tra). Bat lai canh bao bi tam dung khi het han. */
export async function extendPlan(exec: SqlExecutor, chatId: string, days: number, now: number): Promise<number> {
  await ensureAlertSchema(exec);
  await exec.execute({ sql: "INSERT OR IGNORE INTO alert_user (chat_id, plan_until, created_at) VALUES (?, 0, ?)", args: [chatId, now] });
  const cur = await planUntil(exec, chatId);
  const until = Math.max(cur, now) + days * DAY_MS;
  await exec.execute({ sql: "UPDATE alert_user SET plan_until = ?, remind_at = NULL, expired_notice_at = NULL WHERE chat_id = ?", args: [until, chatId] });
  await exec.execute({ sql: "UPDATE price_alert SET status = 'active' WHERE chat_id = ? AND status = 'paused'", args: [chatId] });
  return until;
}

export async function rejectOrder(exec: SqlExecutor, id: string): Promise<Order | null> {
  const o = await getOrder(exec, id);
  if (!o || o.status !== "pending") return o;
  await exec.execute({ sql: "UPDATE pro_order SET claimed_at = NULL WHERE id = ? AND status = 'pending'", args: [id] });
  return o;
}

// ---------------------------------------------------------------- het han
export interface ExpiryWork {
  remind: { chatId: string; planUntil: number }[]; // con <= 3 ngay, chua nhac
  expired: { chatId: string; paused: number }[]; // vua het han: tam dung canh bao vuot goi mien phi
}

/** Nhac truoc 3 ngay (1 lan) + het han -> giu canh bao "tren / duoi" CU NHAT (gioi han mien phi), tam dung phan con lai. */
export async function processExpiry(exec: SqlExecutor, now: number): Promise<ExpiryWork> {
  await ensureAlertSchema(exec);
  const out: ExpiryWork = { remind: [], expired: [] };
  for (const r of await rows(exec, "SELECT chat_id, plan_until FROM alert_user WHERE plan_until > ? AND plan_until <= ? AND remind_at IS NULL", [now, now + 3 * DAY_MS])) {
    const u = await exec.execute({ sql: "UPDATE alert_user SET remind_at = ? WHERE chat_id = ? AND remind_at IS NULL", args: [now, String(r.chat_id)] });
    if ((u.rowsAffected ?? 0) === 1) out.remind.push({ chatId: String(r.chat_id), planUntil: Number(r.plan_until) });
  }
  for (const r of await rows(exec, "SELECT chat_id FROM alert_user WHERE plan_until > 0 AND plan_until <= ? AND expired_notice_at IS NULL", [now])) {
    const chatId = String(r.chat_id);
    const u = await exec.execute({ sql: "UPDATE alert_user SET expired_notice_at = ? WHERE chat_id = ? AND expired_notice_at IS NULL", args: [now, chatId] });
    if ((u.rowsAffected ?? 0) !== 1) continue;
    const act = (await rows(exec, "SELECT id, kind FROM price_alert WHERE chat_id = ? AND status = 'active' ORDER BY id", [chatId]));
    const keep = act.filter((a) => a.kind !== "move").slice(0, FREE_LIMIT).map((a) => Number(a.id));
    const pause = act.map((a) => Number(a.id)).filter((id) => !keep.includes(id));
    for (const id of pause) await exec.execute({ sql: "UPDATE price_alert SET status = 'paused' WHERE id = ? AND status = 'active'", args: [id] });
    out.expired.push({ chatId, paused: pause.length });
  }
  return out;
}

// ---------------------------------------------------------------- thong ke admin
export async function revenueStats(exec: SqlExecutor, now: number): Promise<{ pro: number; alerts: number; users: number; paid30: number; amount30: number; amountAll: number; pending: number }> {
  await ensureAlertSchema(exec);
  const one = async (sql: string, args: SqlValue[] = []) => (await rows(exec, sql, args))[0] ?? {};
  const a = await one("SELECT COUNT(*) AS n FROM alert_user WHERE plan_until > ?", [now]);
  const b = await one("SELECT COUNT(*) AS n, COUNT(DISTINCT chat_id) AS u FROM price_alert WHERE status = 'active'");
  const c = await one("SELECT COUNT(*) AS n, COALESCE(SUM(paid_amount), 0) AS s FROM pro_order WHERE status = 'paid' AND paid_at > ?", [now - 30 * DAY_MS]);
  const d = await one("SELECT COALESCE(SUM(paid_amount), 0) AS s FROM pro_order WHERE status = 'paid'");
  const e = await one("SELECT COUNT(*) AS n FROM pro_order WHERE status = 'pending' AND created_at > ?", [now - ORDER_TTL_MS]);
  return { pro: Number(a.n ?? 0), alerts: Number(b.n ?? 0), users: Number(b.u ?? 0), paid30: Number(c.n ?? 0), amount30: Number(c.s ?? 0), amountAll: Number(d.s ?? 0), pending: Number(e.n ?? 0) };
}
