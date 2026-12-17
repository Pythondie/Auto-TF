// Han ngach AI theo loai (Tarot, Kinh Dich, Giai mong, Hop tuoi, Xem ngay, AI viet dem RIENG): khach / thanh vien
// cho duyet 3 luot moi ngay MOI LOAI (AI viet 10, Chat AI 15)
// (reset 00:00 gio Viet Nam),
// thanh vien DA DUOC ADMIN DUYET + admin khong gioi han (gan voi tai khoan -> thu hoi duoc). CHI chay phia server.
//
// Dem theo:
//   - thanh vien dang nhap: id tai khoan ("u:<id>")
//   - khach: cookie thiet bi ngau nhien atf_tid ("d:<id>") + tran theo IP da bam ("ip:<hmac>", 20 luot / ngay)
//     -> xoa cookie / mo tab an danh khong lach vo han, nhung nhieu nguoi chung 1 IP (4G, wifi quan ca phe) van dung duoc.
// Luu Turso (bang tarot_quota - 1 dong / khoa, ghi de khi sang ngay moi; khong luu IP that). Chua cau hinh Turso
// -> bo dem trong bo nho instance (gan dung).
// Luot chi bi tru khi AI tra loi thanh cong: tru truoc (nguyen tu, khong vuot qua khi bam dong thoi), loi -> hoan lai.
import "server-only";
import crypto from "node:crypto";
import { db, dbConfigured } from "./db";

export const FREE_PER_DAY = 3;
export const IP_PER_DAY = 20;
export const DEVICE_COOKIE = "atf_tid";
/**
 * Loai luot (moi loai dem rieng): tarot (khoa khong tien to - giu nguyen so dem cu) | iching "kd:" | dream (giai mong)
 * "gm:" | match (hop tuoi) "ht:" | day (xem ngay) "nt:" | write (AI viet: caption / tom tat / dich) "vt:" | chat (Chat AI) "ch:".
 */
export const QUOTA_KINDS = { tarot: "", iching: "kd:", dream: "gm:", match: "ht:", day: "nt:", write: "vt:", chat: "ch:" };
/**
 * Luot mien phi moi ngay theo loai (mac dinh FREE_PER_DAY). AI viet ngan + hay dung -> nhieu luot hon.
 * Chat AI: moi tin nhan 1 luot; 15 / ngay giu tong luot duoi tran Tokns Free (600 / ngay) khi nhieu khach.
 */
export const KIND_LIMITS = { write: 10, chat: 15 };
export const quotaKind = (v) => (Object.hasOwn(QUOTA_KINDS, v) ? v : "tarot");
export const kindLimit = (kind) => KIND_LIMITS[quotaKind(kind)] ?? FREE_PER_DAY;
const DEVICE_RE = /^[A-Za-z0-9_-]{16,32}$/;
const VN_OFFSET_MS = 7 * 3600_000;

/** Ngay theo gio Viet Nam (UTC+7), dang YYYY-MM-DD. */
export function vnDay(now = Date.now()) {
  return new Date(now + VN_OFFSET_MS).toISOString().slice(0, 10);
}

/** So giay toi 00:00 gio Viet Nam ke tiep (Retry-After khi het luot). */
export function secondsToReset(now = Date.now()) {
  const vn = now + VN_OFFSET_MS;
  return Math.max(1, Math.ceil((86_400_000 - (vn % 86_400_000)) / 1000));
}

export const unlimited = (access) => Boolean(access && (access.role === "admin" || access.approved));

export const validDeviceId = (v) => typeof v === "string" && DEVICE_RE.test(v);
export const newDeviceId = () => crypto.randomBytes(16).toString("base64url");

const ipKey = (ip) => `ip:${crypto.createHash("sha256").update(`atf-tarot-ip|${process.env.SESSION_SECRET || process.env.GH_PAT || ""}|${ip}`).digest("base64url").slice(0, 22)}`;

/**
 * Cac bo dem ap cho request: [{ key, limit }]. Phan tu dau la bo dem "chinh" (hien so luot con lai cho nguoi dung).
 * Thanh vien da duyet / admin -> [] (khong gioi han).
 */
export function quotaKeys(access, { deviceId, ip }, kind = "tarot") {
  if (unlimited(access)) return [];
  const pre = QUOTA_KINDS[quotaKind(kind)];
  const limit = kindLimit(kind);
  if (access?.user?.id) return [{ key: `${pre}u:${access.user.id}`, limit }];
  const keys = [];
  if (validDeviceId(deviceId)) keys.push({ key: `${pre}d:${deviceId}`, limit });
  if (ip && ip !== "?") keys.push({ key: `${pre}${ipKey(ip)}`, limit: keys.length ? Math.max(IP_PER_DAY, limit * 4) : limit });
  return keys;
}

// ---------------------------------------------------------------------------- kho dem
const SCHEMA = "CREATE TABLE IF NOT EXISTS tarot_quota (k TEXT PRIMARY KEY, day TEXT NOT NULL, n INTEGER NOT NULL)";
let schemaReady = null;
const ensure = () => {
  schemaReady ??= db().execute(SCHEMA).catch((err) => { schemaReady = null; throw err; });
  return schemaReady;
};

const MAX_MEMORY_KEYS = 20_000;
export const memory = new Map(); // key -> { day, n }

const memoryStore = {
  async read(keys, day) {
    return keys.map((k) => { const v = memory.get(k); return v && v.day === day ? v.n : 0; });
  },
  async add(keys, day, delta) {
    return keys.map((k) => {
      const v = memory.get(k);
      const n = Math.max(0, (v && v.day === day ? v.n : 0) + delta);
      memory.delete(k);
      memory.set(k, { day, n });
      if (memory.size > MAX_MEMORY_KEYS) memory.delete(memory.keys().next().value);
      return n;
    });
  },
};

const tursoStore = {
  async read(keys, day) {
    await ensure();
    const r = await db().execute({ sql: `SELECT k, n FROM tarot_quota WHERE day = ? AND k IN (${keys.map(() => "?").join(",")})`, args: [day, ...keys] });
    const got = new Map(r.rows.map((row) => [String(row.k), Number(row.n)]));
    return keys.map((k) => got.get(k) || 0);
  },
  async add(keys, day, delta) {
    await ensure();
    const res = await db().batch(keys.map((k) => ({
      sql: `INSERT INTO tarot_quota (k, day, n) VALUES (?, ?, ?)
            ON CONFLICT(k) DO UPDATE SET n = MAX(0, CASE WHEN tarot_quota.day = excluded.day THEN tarot_quota.n ELSE 0 END + ?), day = excluded.day
            RETURNING n`,
      args: [k, day, Math.max(0, delta), delta],
    })), "write");
    return res.map((r) => Number(r.rows[0]?.n ?? 0));
  },
};

const store = () => (dbConfigured() ? tursoStore : memoryStore);

const summary = (keys, counts) => {
  if (!keys.length) return { unlimited: true };
  // Con lai = it nhat trong cac bo dem (bo dem IP chi chan khi bi lam dung)
  const remaining = Math.max(0, Math.min(...keys.map((q, i) => q.limit - counts[i])));
  return { unlimited: false, limit: keys[0].limit, remaining };
};

/** Trang thai luot hom nay (khong tru). */
export async function quotaStatus(keys, now = Date.now()) {
  if (!keys.length) return { unlimited: true };
  return summary(keys, await store().read(keys.map((q) => q.key), vnDay(now)));
}

/**
 * Giu 1 luot. { ok: true, quota, release() } hoac { ok: false, quota, retryAfter }.
 * release(): hoan luot khi AI loi (goi toi da 1 lan).
 */
export async function reserve(keys, now = Date.now()) {
  if (!keys.length) return { ok: true, quota: { unlimited: true }, release: async () => {} };
  const day = vnDay(now);
  const names = keys.map((q) => q.key);
  const s = store();
  const counts = await s.add(names, day, 1);
  if (counts.some((n, i) => n > keys[i].limit)) {
    const back = await s.add(names, day, -1).catch(() => counts.map((n) => n - 1));
    return { ok: false, quota: summary(keys, back), retryAfter: secondsToReset(now) };
  }
  let released = false;
  return {
    ok: true,
    quota: summary(keys, counts),
    async release() {
      if (released) return;
      released = true;
      await s.add(names, day, -1).catch(() => {});
    },
  };
}

/** Bao tri: xoa dong cua cac ngay truoc (dong cu chi con la rac). */
export async function purgeOldQuota(now = Date.now()) {
  if (!dbConfigured()) return { skipped: "Chưa cấu hình Turso" };
  await ensure();
  const r = await db().execute({ sql: "DELETE FROM tarot_quota WHERE day < ?", args: [vnDay(now)] });
  return { deleted: Number(r.rowsAffected || 0) };
}
