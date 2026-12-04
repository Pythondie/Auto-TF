// Thu hoi phien dang nhap phia server - CHI server.
//
// Cookie phien la token ky HMAC (khong trang thai) -> truoc day "Dang xuat" chi xoa cookie tren trinh duyet:
// ai da trom duoc cookie (malware danh cap cookie / "infostealer log", may dung chung...) van dung tiep toi 7 ngay.
// Module nay them danh sach thu hoi tren Turso:
//   - revoked_sessions(sid, exp): dang xuat -> sid bi thu hoi tren MOI instance (cache am toi da CACHE_MS).
//   - security_state(k, v): "moc dang xuat moi thiet bi" - token co iat < moc -> het hieu luc.
//   (moc va claim `ia` cua token tinh bang mili giay)
//       epoch:admin        moi phien admin
//       epoch:user:<uid>   moi phien cua 1 thanh vien
// Turso loi / chua cau hinh -> chi thu hoi tren instance hien tai (khong khoa admin ngoai cua vi DB su co).
import "server-only";
import { db, dbConfigured } from "./db";

const CACHE_MS = 15_000; // thu hoi lan sang instance khac toi da sau 15 giay
const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS revoked_sessions (sid TEXT PRIMARY KEY, exp INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS idx_revoked_exp ON revoked_sessions (exp)",
  "CREATE TABLE IF NOT EXISTS security_state (k TEXT PRIMARY KEY, v INTEGER NOT NULL)",
];

const local = (globalThis.__atfRevoked ??= { sids: new Map(), epochs: new Map(), cache: new Map() });
let ready = null;
const ensure = () => {
  ready ??= db().batch(SCHEMA, "write").catch((err) => {
    ready = null;
    throw err;
  });
  return ready;
};

export const epochKey = (s) => (s?.role === "admin" ? "epoch:admin" : s?.uid ? `epoch:user:${String(s.uid).slice(0, 40)}` : "");
const nowSec = () => Math.floor(Date.now() / 1000);

function localVerdict(s) {
  const exp = local.sids.get(s.sid);
  if (exp && exp > nowSec()) return true;
  const epoch = local.epochs.get(epochKey(s)) || 0;
  return epoch > 0 && Number(s.ia || 0) < epoch;
}

/**
 * Phien da bi thu hoi chua (dang xuat / dang xuat moi thiet bi)? Chi ton 1 truy van Turso / CACHE_MS / phien.
 * @param {{ sid?: string, ia?: number, role?: string, uid?: string }} s payload cookie da xac thuc chu ky
 */
export async function isSessionRevoked(s) {
  if (!s?.sid) return false;
  if (localVerdict(s)) return true;
  if (!dbConfigured()) return false;
  const key = `${s.sid}|${epochKey(s)}`;
  const hit = local.cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.revoked;
  try {
    await ensure();
    const rs = await db().execute({
      sql: "SELECT (SELECT exp FROM revoked_sessions WHERE sid = ?) AS r, (SELECT v FROM security_state WHERE k = ?) AS e",
      args: [String(s.sid).slice(0, 64), epochKey(s)],
    });
    const row = rs.rows[0] || {};
    const revoked = (row.r != null && Number(row.r) > nowSec()) || (row.e != null && Number(s.ia || 0) < Number(row.e));
    if (local.cache.size > 2_000) local.cache.clear();
    local.cache.set(key, { revoked, at: Date.now() });
    return revoked;
  } catch (err) {
    console.warn(`[session] khong kiem tra duoc thu hoi (Turso): ${String(err?.message || err).slice(0, 120)}`);
    return false;
  }
}

/** Dang xuat 1 phien: thu hoi sid (toi khi token tu het han). */
export async function revokeSession(s) {
  if (!s?.sid) return;
  const exp = Number(s.exp) || nowSec() + 7 * 86400;
  local.sids.set(s.sid, exp);
  local.cache.clear();
  if (!dbConfigured()) return;
  try {
    await ensure();
    await db().batch([
      { sql: "INSERT OR REPLACE INTO revoked_sessions (sid, exp) VALUES (?, ?)", args: [String(s.sid).slice(0, 64), exp] },
      { sql: "DELETE FROM revoked_sessions WHERE exp < ?", args: [nowSec()] },
    ], "write");
  } catch (err) {
    console.warn(`[session] khong luu duoc thu hoi (Turso): ${String(err?.message || err).slice(0, 120)}`);
  }
}

/** Dang xuat moi thiet bi: moi token cung chu (admin / thanh vien) cap truoc thoi diem nay het hieu luc. */
export async function revokeAllSessions(s) {
  const key = epochKey(s);
  if (!key) return;
  const epoch = Date.now();
  local.epochs.set(key, epoch);
  local.cache.clear();
  await revokeSession(s);
  if (!dbConfigured()) return;
  try {
    await ensure();
    await db().execute({ sql: "INSERT OR REPLACE INTO security_state (k, v) VALUES (?, ?)", args: [key, epoch] });
  } catch (err) {
    console.warn(`[session] khong luu duoc moc dang xuat (Turso): ${String(err?.message || err).slice(0, 120)}`);
  }
}

/** Chi dung cho kiem thu. */
export function __resetSessionStore() {
  local.sids.clear();
  local.epochs.clear();
  local.cache.clear();
  ready = null;
}
