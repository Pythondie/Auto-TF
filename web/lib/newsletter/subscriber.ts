// Danh sach nhan ban tin (spec v5 Phase 4.1): bang `subscriber` tren Turso (libSQL = SQLite), double opt-in.
//   pending --(xac nhan: nut Telegram / link email)--> active --(/huy, link huy, bot bi chan)--> unsubscribed
// Bien the SQLite cua spec: timestamptz -> INTEGER (ms epoch), them `last_sent_day` (ngay gio VN) de chong gui trung
// theo ngay va `confirm_sent_at` de khong gui lai thu / tin xac nhan lien tuc.
// Module thuan: nhan SqlExecutor tu ngoai (Turso o server, node:sqlite trong kiem thu) -> khong import server.
import type { SqlExecutor, SqlValue } from "@/lib/data/snapshot";

export type Channel = "tg" | "email";
export type SubStatus = "pending" | "active" | "unsubscribed";

export interface Subscriber {
  id: number;
  channel: Channel;
  externalId: string;
  status: SubStatus;
  token: string;
  createdAt: number;
  confirmedAt: number | null;
  lastSentAt: number | null;
  lastSentDay: string | null;
}

export const SUBSCRIBER_SCHEMA: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS subscriber (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    channel TEXT NOT NULL CHECK (channel IN ('tg', 'email')),
    external_id TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'unsubscribed')),
    token TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    confirmed_at INTEGER,
    last_sent_at INTEGER,
    last_sent_day TEXT,
    confirm_sent_at INTEGER,
    UNIQUE (channel, external_id)
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS subscriber_token_uidx ON subscriber (token)",
  "CREATE INDEX IF NOT EXISTS subscriber_due_idx ON subscriber (status, last_sent_day)",
];

/** Khong gui lai tin / thu xac nhan cho cung 1 dia chi trong khoang nay (chong spam nguoi khac bang form). */
export const CONFIRM_RESEND_MS = 10 * 60_000;
/** Link / nut xac nhan het han sau 7 ngay (dang ky lai de nhan link moi). */
export const CONFIRM_TTL_MS = 7 * 86400_000;

const ready = new WeakMap<SqlExecutor, Promise<unknown>>();

export function ensureSubscriberSchema(exec: SqlExecutor): Promise<unknown> {
  let p = ready.get(exec);
  if (!p) {
    p = exec.batch(SUBSCRIBER_SCHEMA.map((sql) => ({ sql, args: [] })), "write").catch((err: unknown) => {
      ready.delete(exec);
      throw err;
    });
    ready.set(exec, p);
  }
  return p;
}

/** Token 256 bit, base64url (43 ky tu) - vua callback_data Telegram (<= 64 byte) va URL. */
export function newToken(): string {
  const b = new Uint8Array(32);
  globalThis.crypto.getRandomValues(b);
  return Buffer.from(b).toString("base64url");
}

export const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

/** Email: chu thuong, bo khoang trang; sai dinh dang -> null. */
export function normalizeEmail(raw: unknown): string | null {
  const s = String(raw ?? "").trim().toLowerCase();
  if (s.length < 6 || s.length > 254) return null;
  return /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(s) ? s : null;
}

/** Telegram chat_id: so nguyen (nhom / kenh co the am, vd -100...) hoac @tenkenh. */
export function normalizeChatId(raw: unknown): string | null {
  const s = String(raw ?? "").trim();
  return /^-?\d{1,20}$/.test(s) || /^@[A-Za-z0-9_]{5,32}$/.test(s) ? s : null;
}

const num = (v: unknown): number | null => (v === null || v === undefined || v === "" ? null : Number(v));

function toSub(r: Record<string, unknown>): Subscriber {
  return {
    id: Number(r.id),
    channel: String(r.channel) as Channel,
    externalId: String(r.external_id),
    status: String(r.status) as SubStatus,
    token: String(r.token),
    createdAt: Number(r.created_at),
    confirmedAt: num(r.confirmed_at),
    lastSentAt: num(r.last_sent_at),
    lastSentDay: r.last_sent_day === null || r.last_sent_day === undefined ? null : String(r.last_sent_day),
  };
}

const COLS = "id, channel, external_id, status, token, created_at, confirmed_at, last_sent_at, last_sent_day, confirm_sent_at";

async function one(exec: SqlExecutor, where: string, args: SqlValue[]): Promise<(Subscriber & { confirmSentAt: number | null }) | null> {
  await ensureSubscriberSchema(exec);
  const res = await exec.execute({ sql: `SELECT ${COLS} FROM subscriber WHERE ${where} LIMIT 1`, args });
  const r = Array.from(res.rows)[0];
  return r ? { ...toSub(r), confirmSentAt: num(r.confirm_sent_at) } : null;
}

export const findByTarget = (exec: SqlExecutor, channel: Channel, externalId: string) => one(exec, "channel = ? AND external_id = ?", [channel, externalId]);
export const findByToken = (exec: SqlExecutor, token: string) => (TOKEN_RE.test(token) ? one(exec, "token = ?", [token]) : Promise.resolve(null));

export type RequestOutcome =
  | { kind: "created" | "resent"; token: string } // can gui tin / thu xac nhan kem token
  | { kind: "already-active"; token: string }
  | { kind: "throttled"; retryAfterSec: number };

/**
 * Buoc 1 double opt-in: tao (hoac dat lai) ban ghi 'pending' + token moi. KHONG kich hoat - nguoi nhan phai bam xac nhan.
 * - Da 'active' -> giu nguyen (khong gui gi them).
 * - 'pending' vua gui xac nhan < 10 phut -> throttled (khong gui lai).
 * - 'unsubscribed' -> quay lai 'pending' voi token moi (dang ky lai van phai xac nhan lai).
 */
export async function requestSubscription(exec: SqlExecutor, channel: Channel, externalId: string, now: number = Date.now()): Promise<RequestOutcome> {
  const cur = await findByTarget(exec, channel, externalId);
  if (cur?.status === "active") return { kind: "already-active", token: cur.token };
  if (cur?.status === "pending" && cur.confirmSentAt && now - cur.confirmSentAt < CONFIRM_RESEND_MS) {
    return { kind: "throttled", retryAfterSec: Math.ceil((cur.confirmSentAt + CONFIRM_RESEND_MS - now) / 1000) };
  }
  const token = newToken();
  if (!cur) {
    // INSERT OR IGNORE: 2 request song song cho cung dia chi -> chi 1 dong; ben thua doc lai dong da co
    const res = await exec.execute({
      sql: "INSERT OR IGNORE INTO subscriber (channel, external_id, status, token, created_at, confirm_sent_at) VALUES (?, ?, 'pending', ?, ?, ?)",
      args: [channel, externalId, token, now, now],
    });
    if ((res.rowsAffected ?? 1) === 1) return { kind: "created", token };
    return requestSubscription(exec, channel, externalId, now);
  }
  await exec.execute({
    sql: "UPDATE subscriber SET status = 'pending', token = ?, confirm_sent_at = ?, confirmed_at = NULL WHERE id = ? AND status <> 'active'",
    args: [token, now, cur.id],
  });
  return { kind: "resent", token };
}

/** Buoc 2: token hop le -> 'active'. Token sai / da huy -> null (route tra 404, khong gui gi). */
export async function confirmSubscription(exec: SqlExecutor, token: string, now: number = Date.now()): Promise<Subscriber | null> {
  const cur = await findByToken(exec, token);
  if (!cur || cur.status === "unsubscribed") return null;
  if (cur.status === "pending" && now - (cur.confirmSentAt ?? cur.createdAt) > CONFIRM_TTL_MS) return null;
  if (cur.status === "pending") {
    await exec.execute({ sql: "UPDATE subscriber SET status = 'active', confirmed_at = ? WHERE id = ? AND status = 'pending'", args: [now, cur.id] });
    return { ...cur, status: "active", confirmedAt: now };
  }
  return cur;
}

/** Huy theo token (link trong tin / thu) hoac theo dia chi (/huy trong Telegram). Tra ban ghi (da huy) hoac null. */
export async function unsubscribe(exec: SqlExecutor, by: { token: string } | { channel: Channel; externalId: string }): Promise<Subscriber | null> {
  const cur = "token" in by ? await findByToken(exec, by.token) : await findByTarget(exec, by.channel, by.externalId);
  if (!cur) return null;
  if (cur.status !== "unsubscribed") await exec.execute({ sql: "UPDATE subscriber SET status = 'unsubscribed' WHERE id = ?", args: [cur.id] });
  return { ...cur, status: "unsubscribed" };
}

/** Kenh Telegram cua chu site (TELEGRAM_CHANNEL_ID): chu site tu cau hinh = da dong y -> 'active' luon. */
export async function ensureOwnerChannel(exec: SqlExecutor, chatId: string, now: number = Date.now()): Promise<void> {
  await ensureSubscriberSchema(exec);
  await exec.execute({
    sql: "INSERT OR IGNORE INTO subscriber (channel, external_id, status, token, created_at, confirmed_at) VALUES ('tg', ?, 'active', ?, ?, ?)",
    args: [chatId, newToken(), now, now],
  });
}

/** Nguoi 'active' CHUA nhan ban tin ngay `day` (gio VN). */
export async function listDue(exec: SqlExecutor, day: string, channel?: Channel): Promise<Subscriber[]> {
  await ensureSubscriberSchema(exec);
  const res = await exec.execute({
    sql: `SELECT ${COLS} FROM subscriber WHERE status = 'active' AND (last_sent_day IS NULL OR last_sent_day <> ?)${channel ? " AND channel = ?" : ""} ORDER BY id`,
    args: channel ? [day, channel] : [day],
  });
  return Array.from(res.rows).map(toSub);
}

/** So nguoi 'active' + so nguoi da nhan ban tin ngay `day`. */
export async function countActive(exec: SqlExecutor, day: string): Promise<{ active: number; sentToday: number }> {
  await ensureSubscriberSchema(exec);
  const res = await exec.execute({
    sql: "SELECT COUNT(*) AS n, COALESCE(SUM(CASE WHEN last_sent_day = ? THEN 1 ELSE 0 END), 0) AS s FROM subscriber WHERE status = 'active'",
    args: [day],
  });
  const r = Array.from(res.rows)[0];
  return { active: Number(r?.n ?? 0), sentToday: Number(r?.s ?? 0) };
}

/**
 * Giu cho "da gui hom nay" TRUOC khi gui (toi da 1 lan / ngay / nguoi ke ca khi 2 cron chay chong nhau):
 * chi 1 lenh UPDATE co dieu kien thang -> true = duoc gui; false = ban khac da gui / da huy.
 */
export async function claimToday(exec: SqlExecutor, id: number, day: string, now: number = Date.now()): Promise<boolean> {
  const res = await exec.execute({
    sql: "UPDATE subscriber SET last_sent_day = ?, last_sent_at = ? WHERE id = ? AND status = 'active' AND (last_sent_day IS NULL OR last_sent_day <> ?)",
    args: [day, now, id, day],
  });
  return (res.rowsAffected ?? 0) === 1;
}
