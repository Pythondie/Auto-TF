// Goc Deal / Shopee Affiliate - luu tru Turso (CHI server).
//  - Bang affiliate_deals (the deal) + affiliate_settings (cau hinh widget). Tao bang bang CREATE TABLE IF NOT EXISTS
//    -> an toan khi chay lai, khong dung toi bang / du lieu hien co. Cot moi (sau nay) them bang ALTER co bat loi trung cot.
//  - Doc cong khai: ghi nho trong bo nho instance 30 giay (giam truy van Turso); admin ghi -> xoa ghi nho ngay.
import crypto from "node:crypto";
import { db, dbConfigured } from "./db";
import {
  DEFAULT_IMAGE_HOSTS, DEFAULT_LINK_HOSTS, DEFAULT_SETTINGS, DealError, FINANCE_CATEGORY, LIMITS, cleanDeal, cleanSettings, parseHosts,
} from "./affiliate-rules";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS affiliate_deals (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    price_label TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    affiliate_url TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'khac',
    is_active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  "CREATE INDEX IF NOT EXISTS idx_affiliate_deals_active ON affiliate_deals (is_active, sort_order, created_at)",
  `CREATE TABLE IF NOT EXISTS affiliate_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
];
// Cot bo sung cho ban sau: [ten, dinh nghia]. Bang cu thieu cot -> ALTER; da co -> bo qua loi "duplicate column".
const MIGRATIONS = [];

let schemaReady = null;
export function ensureAffiliateSchema() {
  schemaReady ??= (async () => {
    await db().batch(SCHEMA, "write");
    for (const [col, def] of MIGRATIONS) {
      try {
        await db().execute(`ALTER TABLE affiliate_deals ADD COLUMN ${col} ${def}`);
      } catch (err) {
        if (!/duplicate column/i.test(String(err?.message))) throw err;
      }
    }
  })().catch((err) => {
    schemaReady = null; // lan sau thu lai
    throw err;
  });
  return schemaReady;
}

export const affiliateConfigured = () => dbConfigured();

/** Danh sach ten mien cho phep (mac dinh + env, khong trung). */
export function allowedHosts() {
  const uniq = (a) => [...new Set(a)];
  return {
    link: uniq([...DEFAULT_LINK_HOSTS, ...parseHosts(process.env.AFFILIATE_LINK_HOSTS)]),
    image: uniq([...DEFAULT_IMAGE_HOSTS, ...parseHosts(process.env.AFFILIATE_IMAGE_HOSTS)]),
  };
}

const toDeal = (r) => ({
  id: String(r.id),
  title: String(r.title),
  description: String(r.description || ""),
  price_label: String(r.price_label || ""),
  image_url: String(r.image_url || ""),
  affiliate_url: String(r.affiliate_url),
  category: String(r.category || "khac"),
  is_active: Number(r.is_active) === 1,
  sort_order: Number(r.sort_order) || 0,
  created_at: Number(r.created_at),
  updated_at: Number(r.updated_at),
});
// Ban cong khai: khong can created_at / updated_at / is_active (deal tat khong bao gio ra ngoai)
const toPublic = ({ id, title, description, price_label, image_url, affiliate_url, category }) =>
  ({ id, title, description, price_label, image_url, affiliate_url, category });

const COLUMNS = "id, title, description, price_label, image_url, affiliate_url, category, is_active, sort_order, created_at, updated_at";
const ORDER = "ORDER BY sort_order ASC, created_at DESC";

// ---------------------------------------------------------------------------- cau hinh widget
async function readSettings() {
  const r = await db().execute({ sql: "SELECT value FROM affiliate_settings WHERE key = 'widget'", args: [] });
  if (!r.rows.length) return { ...DEFAULT_SETTINGS };
  try {
    return cleanSettings(JSON.parse(String(r.rows[0].value)));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function getSettings() {
  await ensureAffiliateSchema();
  return readSettings();
}

export async function saveSettings(patch, now = Date.now()) {
  await ensureAffiliateSchema();
  const next = cleanSettings(patch, await readSettings());
  await db().execute({
    sql: `INSERT INTO affiliate_settings (key, value, updated_at) VALUES ('widget', ?, ?)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    args: [JSON.stringify(next), now],
  });
  invalidate();
  return next;
}

// ---------------------------------------------------------------------------- doc cong khai (co ghi nho)
const MEMO_MS = 30_000;
let memo = null; // { at, value: { enabled, vipMode, deals } }
let inflight = null;

export function invalidate() {
  memo = null;
}

async function loadPublic() {
  await ensureAffiliateSchema();
  const [settings, rows] = await Promise.all([
    readSettings(),
    db().execute({ sql: `SELECT ${COLUMNS} FROM affiliate_deals WHERE is_active = 1 ${ORDER} LIMIT ?`, args: [LIMITS.publicDeals] }),
  ]);
  // Tat widget -> khong tra deal nao (khong lo danh sach khi admin da an)
  return { ...settings, deals: settings.enabled ? rows.rows.map((r) => toPublic(toDeal(r))) : [] };
}

/** { enabled, vipMode, deals[] } cho GET /api/affiliate. Nem loi khi Turso hong (route tra 503). */
export async function publicDeals(now = Date.now()) {
  if (memo && now - memo.at < MEMO_MS) return memo.value;
  inflight ??= loadPublic().then((value) => {
    memo = { at: Date.now(), value };
    return value;
  }).finally(() => { inflight = null; });
  return inflight;
}

const STALE_MS = 10 * 60_000;

function refreshInBackground() {
  if (inflight) return;
  const work = publicDeals().catch(() => null);
  // Giu function song toi khi doc xong (Vercel dong bang instance ngay sau response neu khong co after())
  import("next/server").then(({ after }) => after(() => work)).catch(() => {});
}

/**
 * Cho trang chu (server render): { enabled, vipMode, count } trong toi da waitMs, qua han / loi / chua cau hinh -> null
 * (trinh duyet dung ban nho lan truoc). Lan cham van tiep tuc nen -> lan render sau co san trong ghi nho.
 */
export async function peekAffiliateMeta(waitMs = 150) {
  if (!dbConfigured()) return null;
  // Goc Deal khong hien uu dai tai chinh -> khong dem (tranh hien Goc Deal rong)
  const meta = (v) => ({ enabled: v.enabled, vipMode: v.vipMode, count: v.deals.filter((d) => d.category !== FINANCE_CATEGORY).length });
  if (memo) {
    const age = Date.now() - memo.at;
    if (age < MEMO_MS) return meta(memo.value);
    // stale-while-revalidate: ban ghi nho cu (<= 10 phut) tra NGAY, doc Turso (Tokyo, ~100 ms tu sin1) chay nen
    // -> trang chu khong con cho Turso moi 30 giay. Admin sua deal tren instance nay -> invalidate() = doc moi ngay.
    if (age < STALE_MS) {
      refreshInBackground();
      return meta(memo.value);
    }
  }
  let timer;
  try {
    const v = await Promise.race([
      publicDeals(),
      new Promise((r) => { timer = setTimeout(() => r(null), waitMs); }),
    ]);
    return v ? meta(v) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Uu dai tai chinh (danh muc "tai-chinh") cho trang giá vàng / tỷ giá / lãi suất - render tu server.
 * Cung co che peekAffiliateMeta: ghi nho moi tra ngay, cu <= 10 phut tra ngay + doc nen, chua co -> cho toi da waitMs.
 * Chua cau hinh Turso / loi / qua han / admin tat widget -> [] (khong hien gi, KHONG bao gio bia uu dai).
 */
export async function peekFinanceOffers(waitMs = 150, limit = 3) {
  if (!dbConfigured()) return [];
  const pick = (v) => (v?.enabled ? v.deals.filter((d) => d.category === FINANCE_CATEGORY).slice(0, limit) : []);
  if (memo) {
    const age = Date.now() - memo.at;
    if (age < MEMO_MS) return pick(memo.value);
    if (age < STALE_MS) {
      refreshInBackground();
      return pick(memo.value);
    }
  }
  let timer;
  try {
    const v = await Promise.race([
      publicDeals(),
      new Promise((r) => { timer = setTimeout(() => r(null), waitMs); }),
    ]);
    return pick(v);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------- admin
export async function listAllDeals() {
  await ensureAffiliateSchema();
  const [settings, rows] = await Promise.all([
    readSettings(),
    db().execute({ sql: `SELECT ${COLUMNS} FROM affiliate_deals ${ORDER} LIMIT ?`, args: [LIMITS.deals] }),
  ]);
  return { settings, deals: rows.rows.map(toDeal) };
}

async function getDeal(id) {
  const r = await db().execute({ sql: `SELECT ${COLUMNS} FROM affiliate_deals WHERE id = ?`, args: [id] });
  return r.rows.length ? toDeal(r.rows[0]) : null;
}

export const DEAL_ID_RE = /^d_[A-Za-z0-9_-]{10,32}$/;
const newId = () => `d_${crypto.randomBytes(9).toString("base64url")}`;

function checkId(id) {
  if (typeof id !== "string" || !DEAL_ID_RE.test(id)) throw new DealError("id không hợp lệ", { field: "id" });
  return id;
}

export async function createDeal(input, now = Date.now()) {
  const d = cleanDeal(input, { linkHosts: allowedHosts().link, imageHosts: allowedHosts().image });
  await ensureAffiliateSchema();
  const count = await db().execute({ sql: "SELECT COUNT(*) AS n FROM affiliate_deals", args: [] });
  if (Number(count.rows[0]?.n) >= LIMITS.deals) {
    throw new DealError(`Đã đủ ${LIMITS.deals} deal – xóa bớt deal cũ trước khi thêm`, { code: "too_many", status: 409 });
  }
  const id = newId();
  await db().execute({
    sql: `INSERT INTO affiliate_deals (id, title, description, price_label, image_url, affiliate_url, category, is_active, sort_order, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [id, d.title, d.description, d.price_label, d.image_url, d.affiliate_url, d.category, d.is_active ? 1 : 0, d.sort_order, now, now],
  });
  invalidate();
  return getDeal(id);
}

export async function updateDeal(id, patch, now = Date.now()) {
  checkId(id);
  const d = cleanDeal(patch, { partial: true, linkHosts: allowedHosts().link, imageHosts: allowedHosts().image });
  await ensureAffiliateSchema();
  // Ten cot lay tu ket qua cleanDeal (danh sach co dinh) - khong bao gio tu input
  const cols = Object.keys(d);
  const args = cols.map((c) => (c === "is_active" ? (d[c] ? 1 : 0) : d[c]));
  const r = await db().execute({
    sql: `UPDATE affiliate_deals SET ${cols.map((c) => `${c} = ?`).join(", ")}, updated_at = ? WHERE id = ?`,
    args: [...args, now, id],
  });
  if (!r.rowsAffected) throw new DealError("Không tìm thấy deal", { code: "not_found", status: 404 });
  invalidate();
  return getDeal(id);
}

export async function deleteDeal(id) {
  checkId(id);
  await ensureAffiliateSchema();
  const r = await db().execute({ sql: "DELETE FROM affiliate_deals WHERE id = ?", args: [id] });
  invalidate();
  return { deleted: r.rowsAffected > 0 };
}

export { DealError };
