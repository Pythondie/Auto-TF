// Thong bao day "Que sang" (CHI server): luu dang ky Web Push (Turso, bang push_subs) + gui luc 07:00 (cron bao tri).
// Khoa VAPID: VAPID_PRIVATE_KEY (tuy chon) hoac tu suy ra on dinh tu khoa bi mat cua server -> khong can them cau hinh.
// Chi luu endpoint + khoa ma hoa cua trinh duyet + Chi tuoi / hanh menh (khong luu ngay sinh).
import "server-only";
import { db, dbConfigured } from "./db";
import { keyedHash } from "./server";
import { siteOrigin } from "./site";
import { sendPush, validEndpoint, validPublicKey, vapidFromPrivate, vapidFromSeed } from "./web-push";
import { morningReading, vnDate } from "./morning";

const SCHEMA = `CREATE TABLE IF NOT EXISTS push_subs (
  endpoint TEXT PRIMARY KEY,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  prefs TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  last_sent TEXT NOT NULL DEFAULT ''
)`;
let ready = null;
const ensure = () => {
  ready ??= db().execute(SCHEMA).catch((err) => { ready = null; throw err; });
  return ready;
};

let vapidCache = null;
export function vapid() {
  if (vapidCache) return vapidCache;
  const own = String(process.env.VAPID_PRIVATE_KEY || "").trim();
  vapidCache = own ? vapidFromPrivate(own) : vapidFromSeed(Buffer.from(keyedHash("web-push-vapid|v1"), "base64url"));
  return vapidCache;
}
const subject = () => String(process.env.VAPID_SUBJECT || "").trim() || siteOrigin();

export function pushEnabled() {
  if (!dbConfigured()) return false;
  try {
    vapid();
    return true;
  } catch {
    return false;
  }
}

const ELEMENTS = ["Kim", "Mộc", "Thủy", "Hỏa", "Thổ"];
/** Kiem tra dang ky tu client -> { endpoint, p256dh, auth, prefs } hoac null. */
export function parseSubscription(body) {
  const s = body?.subscription;
  const endpoint = typeof s?.endpoint === "string" ? s.endpoint : "";
  const p256dh = typeof s?.keys?.p256dh === "string" ? s.keys.p256dh : "";
  const auth = typeof s?.keys?.auth === "string" ? s.keys.auth : "";
  if (!validEndpoint(endpoint) || !validPublicKey(p256dh) || Buffer.from(auth, "base64url").length !== 16) return null;
  const p = body.prefs || {};
  const prefs = {};
  if (Number.isInteger(p.chi) && p.chi >= 0 && p.chi < 12) prefs.chi = p.chi;
  if (ELEMENTS.includes(p.menh)) prefs.menhElement = p.menh;
  return { endpoint, p256dh, auth, prefs };
}

export async function saveSubscription(sub, now = Date.now()) {
  await ensure();
  await db().execute({
    sql: `INSERT INTO push_subs (endpoint, p256dh, auth, prefs, created_at) VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, prefs = excluded.prefs`,
    args: [sub.endpoint, sub.p256dh, sub.auth, JSON.stringify(sub.prefs), now],
  });
}

export async function removeSubscription(endpoint) {
  await ensure();
  await db().execute({ sql: "DELETE FROM push_subs WHERE endpoint = ?", args: [String(endpoint || "")] });
}

const payloadFor = (prefs, date) => {
  const r = morningReading(date, prefs);
  return { title: r.title, body: r.body, url: r.url, tag: `que-sang-${r.key}`, icon: "/icons/icon-192.png" };
};

/** Gui thu ngay cho 1 dang ky (nut "Gui thu" o tab Nhat ky). */
export async function sendTest(sub, now = Date.now()) {
  return sendPush({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payloadFor(sub.prefs, vnDate(now)), vapid(), { subject: subject(), urgency: "high" });
}

/**
 * Cron 07:00: gui "Que sang" toi moi dang ky chua nhan hom nay (8 song song), xoa dang ky het han (404 / 410).
 * -> { sent, failed, removed, total } | { skipped }.
 */
export async function sendMorning({ now = Date.now(), limit = 3000, fetchImpl = fetch } = {}) {
  if (!pushEnabled()) return { skipped: "Chưa cấu hình Turso" };
  await ensure();
  const date = vnDate(now);
  const day = `${date.y}-${date.m}-${date.d}`;
  const rows = (await db().execute({ sql: "SELECT endpoint, p256dh, auth, prefs FROM push_subs WHERE last_sent <> ? LIMIT ?", args: [day, limit] })).rows;
  const keys = vapid();
  const subj = subject();
  let sent = 0;
  let failed = 0;
  const gone = [];
  const done = [];
  let i = 0;
  const worker = async () => {
    while (i < rows.length) {
      const row = rows[i];
      i += 1;
      let prefs = {};
      try { prefs = JSON.parse(String(row.prefs || "{}")); } catch { /* bo qua */ }
      try {
        const r = await sendPush({ endpoint: String(row.endpoint), keys: { p256dh: String(row.p256dh), auth: String(row.auth) } }, payloadFor(prefs, date), keys, { subject: subj, fetchImpl });
        if (r.ok) { sent += 1; done.push(String(row.endpoint)); } else { failed += 1; if (r.gone) gone.push(String(row.endpoint)); }
      } catch {
        failed += 1;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(8, rows.length) }, worker));
  const stmts = [
    ...gone.map((e) => ({ sql: "DELETE FROM push_subs WHERE endpoint = ?", args: [e] })),
    ...done.map((e) => ({ sql: "UPDATE push_subs SET last_sent = ? WHERE endpoint = ?", args: [day, e] })),
  ];
  for (let k = 0; k < stmts.length; k += 200) await db().batch(stmts.slice(k, k + 200), "write");
  return { sent, failed, removed: gone.length, total: rows.length };
}
