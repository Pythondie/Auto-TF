// Webhook InstaBox (https://instabox.sh/docs/webhooks.md) - CHI phia server.
// Chuan Standard Webhooks: header webhook-id / webhook-timestamp / webhook-signature ("v1,<base64 HMAC-SHA256>"
// cua `${id}.${timestamp}.${rawBody}`, khoa = phan base64 sau "whsec_" cua INSTABOX_WEBHOOK_SECRET).
//  - Lech gio > 5 phut -> tu choi (chong phat lai). So sanh hang thoi gian (timingSafeEqual).
//  - Sau khi xoay secret, header co 2 chu ky trong 24 gio: chap nhan khi 1 trong so khop. Env co the chua nhieu secret
//    (cach nhau bang dau phay / khoang trang) de chuyen secret khong mat su kien.
//  - Tra 2xx NGAY (InstaBox chi cho 10 giay); ghi Turso co timeout, Telegram + don dep chay sau khi tra loi (after()).
//  - Chong trung: webhook-id giong nhau o moi lan thu lai -> INSERT OR IGNORE, lan sau tra 200 { duplicate }.
import crypto from "node:crypto";
import { sendTelegram } from "./server";
import { isPhone, recordSessionStop, releaseFromWebhook } from "./cloud-phone";
import { isEmulator, ledger, recordStop } from "./sandbox-emulator";

export const TOLERANCE_SECONDS = 300;
export const MAX_BODY_BYTES = 256 * 1024;
const KEEP_DAYS = 30;
const TELEGRAM_TIMEOUT_MS = 5000;

// ---------------------------------------------------------------------------- secret + chu ky
/**
 * Cac khoa HMAC hop le (whsec_<base64>) tu INSTABOX_WEBHOOK_SECRET va INSTABOX_WEBHOOK_SECRET_2..._5 (moi tai khoan InstaBox
 * co endpoint webhook + secret rieng, cung tro ve /api/webhooks/instabox). Secret sai dinh dang bi bo qua.
 */
export function webhookKeys() {
  const raw = [1, 2, 3, 4, 5].map((n) => process.env[n === 1 ? "INSTABOX_WEBHOOK_SECRET" : `INSTABOX_WEBHOOK_SECRET_${n}`] || "").join(" ");
  return raw
    .split(/[\s,]+/)
    .filter((s) => s.startsWith("whsec_"))
    .map((s) => {
      const b64 = s.slice(6);
      if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return null;
      const key = Buffer.from(b64, "base64");
      return key.length >= 16 ? key : null;
    })
    .filter(Boolean);
}
export const webhookConfigured = () => webhookKeys().length > 0;

const ID_RE = /^[\x21-\x7e]{1,256}$/;
const TS_RE = /^\d{1,12}$/;

/** Kiem tra chu ky. Tra { ok: true } | { ok: false, reason: missing_headers | bad_id | timestamp | signature | not_configured }. */
export function verifySignature({ id, timestamp, signature, body }, keys = webhookKeys(), nowSec = Math.floor(Date.now() / 1000)) {
  if (!keys.length) return { ok: false, reason: "not_configured" };
  if (!id || !timestamp || !signature) return { ok: false, reason: "missing_headers" };
  if (!ID_RE.test(id)) return { ok: false, reason: "bad_id" };
  if (!TS_RE.test(timestamp) || Math.abs(nowSec - Number(timestamp)) > TOLERANCE_SECONDS) return { ok: false, reason: "timestamp" };
  const content = `${id}.${timestamp}.${body}`;
  const given = String(signature).split(" ").slice(0, 8)
    .map((s) => (s.startsWith("v1,") ? Buffer.from(s.slice(3), "base64") : null))
    .filter((b) => b && b.length === 32);
  for (const key of keys) {
    const want = crypto.createHmac("sha256", key).update(content).digest();
    if (given.some((got) => crypto.timingSafeEqual(got, want))) return { ok: true };
  }
  return { ok: false, reason: "signature" };
}

/** Ky 1 noi dung (dung cho kiem thu / script tu gui thu). */
export function signPayload(secret, id, timestamp, body) {
  const key = Buffer.from(String(secret).replace(/^whsec_/, ""), "base64");
  return `v1,${crypto.createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64")}`;
}

// ---------------------------------------------------------------------------- tom tat su kien
const clip = (v, n = 80) => (v == null ? null : String(v).slice(0, n));

/** Rut gon su kien (khong giu payload tho): { id, type, at, machine{id,name,metadata}, state, previousState, reason, ours, via }. */
export function summarizeEvent(evt) {
  const data = evt?.data && typeof evt.data === "object" ? evt.data : {};
  const box = data.sandbox || data.machine || null;
  const snap = data.snapshot || null;
  const meta = box?.metadata && typeof box.metadata === "object" ? box.metadata : {};
  const machine = box ? { id: clip(box.id), name: clip(box.name), metadata: { app: clip(meta.app, 40), via: clip(meta.via, 20), owner: clip(meta.owner, 40) } } : null;
  return {
    eventId: clip(evt?.id),
    type: clip(evt?.type, 40) || "unknown",
    at: clip(evt?.createdAt, 40),
    machine,
    snapshot: snap ? { id: clip(snap.id), name: clip(snap.name) } : null,
    state: clip(data.state, 30),
    previousState: clip(data.previousState, 30),
    reason: clip(data.reason, 40),
    ours: meta.app === "tocvinhuni",
    via: meta.app === "tocvinhuni" ? clip(meta.via, 20) || "admin" : null,
  };
}

const AUTO_REASONS = new Set(["idle", "system", "archive", "limit", "max_run", "plan_limit"]);

/** Co bao Telegram cho admin khong (tranh spam: bo su kien do chinh admin / web chu dong lam). */
export function shouldNotify(s) {
  if (s.type === "webhook.test") return true;
  if (["sandbox.error", "snapshot.failed", "sandbox.queue_ended"].includes(s.type)) return true;
  if (s.type === "sandbox.created" && s.machine && !s.ours) return true; // may la -> co the lo khoa API
  if (["sandbox.suspended", "sandbox.stopped", "sandbox.deleted"].includes(s.type) && s.reason && AUTO_REASONS.has(s.reason)) return true;
  return false;
}

const TYPE_VI = {
  "webhook.test": "🧪 Webhook thử",
  "sandbox.created": "🆕 Máy được tạo",
  "sandbox.started": "▶️ Máy sẵn sàng",
  "sandbox.stopped": "⏹️ Máy đã dừng",
  "sandbox.suspended": "⏸️ Máy tạm dừng",
  "sandbox.error": "❌ Máy lỗi",
  "sandbox.deleted": "🗑️ Máy đã xóa",
  "sandbox.queued": "⏳ Máy chờ GPU",
  "sandbox.queue_ended": "⌛ Hết chờ GPU",
  "snapshot.created": "📸 Snapshot sẵn sàng",
  "snapshot.failed": "❌ Snapshot lỗi",
  "snapshot.deleted": "🗑️ Snapshot đã xóa",
};
const VIA_VI = { phone: "Điện thoại Cloud", emulator: "Trình giả lập", admin: "bảng InstaBox" };
const REASON_VI = { idle: "rảnh quá lâu", system: "hệ thống ghi nhận (vd. sập)", archive: "lưu trữ", user: "người dùng", wake: "đánh thức" };

export function formatTelegram(s, { released } = {}) {
  const target = s.machine ? `${s.machine.name || s.machine.id} (${s.machine.id})` : s.snapshot ? `${s.snapshot.name || s.snapshot.id}` : "";
  const lines = [`InstaBox · ${TYPE_VI[s.type] || s.type}${target ? `: ${target}` : ""}`];
  if (s.machine) lines.push(s.ours ? `Nguồn: ${VIA_VI[s.via] || s.via}` : "⚠️ Máy KHÔNG do web tạo – nếu không phải bạn, thu hồi INSTABOX_API_KEY ngay");
  if (s.state) lines.push(`Trạng thái: ${s.previousState ? `${s.previousState} → ` : ""}${s.state}${s.reason ? ` · lý do: ${REASON_VI[s.reason] || s.reason}` : ""}`);
  if (released) lines.push("🧹 Phiên Cloud Android đã được thu hồi tự động để giải phóng máy");
  if (s.type === "webhook.test") lines.push("✅ Chữ ký hợp lệ – webhook /api/webhooks/instabox hoạt động");
  return lines.join("\n");
}

// ---------------------------------------------------------------------------- nhat ky (Turso)
const EVENTS_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS instabox_events (
    webhook_id TEXT PRIMARY KEY,
    event_id TEXT,
    type TEXT NOT NULL,
    machine_id TEXT,
    state TEXT,
    reason TEXT,
    via TEXT,
    event_at TEXT,
    received_at INTEGER NOT NULL,
    notified INTEGER NOT NULL DEFAULT 0
  )`,
  "CREATE INDEX IF NOT EXISTS idx_instabox_events_received ON instabox_events (received_at)",
];
let eventsReady = null;
const events = (fn) => ledger(async (c) => {
  eventsReady ??= c.batch(EVENTS_SCHEMA, "write").catch((err) => {
    eventsReady = null;
    throw err;
  });
  await eventsReady;
  return fn(c);
});

// Du phong khi Turso khong dung duoc: nho webhook-id trong bo nho cua instance dang am (toi da 500 id, 3 ngay)
const SEEN_MAX = 500;
const SEEN_TTL_MS = 3 * 86_400_000;
const seen = new Map();
function seenBefore(webhookId, now) {
  for (const [k, t] of seen) {
    if (seen.size <= SEEN_MAX && t > now - SEEN_TTL_MS) break;
    seen.delete(k);
  }
  if (seen.has(webhookId)) return true;
  seen.set(webhookId, now);
  return false;
}

/** true = su kien moi, false = trung (da nhan), null = Turso khong dung duoc (van xu ly, khong chan webhook). */
async function recordEvent(webhookId, s, now) {
  const r = await events((c) => c.execute({
    sql: `INSERT OR IGNORE INTO instabox_events (webhook_id, event_id, type, machine_id, state, reason, via, event_at, received_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [webhookId, s.eventId, s.type, s.machine?.id || s.snapshot?.id || null, s.state, s.reason, s.via, s.at, now],
  }));
  return r === null ? null : r.rowsAffected > 0;
}

/** Su kien gan nhat cho bang admin. Loi -> []. */
export async function recentEvents(limit = 8) {
  const r = await events((c) => c.execute({
    sql: "SELECT type, machine_id, state, reason, via, event_at, received_at, notified FROM instabox_events ORDER BY received_at DESC LIMIT ?",
    args: [Math.max(1, Math.min(30, limit))],
  }));
  return (r?.rows || []).map((x) => ({
    type: x.type, machineId: x.machine_id, state: x.state, reason: x.reason, via: x.via, at: x.event_at, receivedAt: Number(x.received_at), notified: Number(x.notified) === 1,
  }));
}

/** Gui Telegram toi da 5 giay (sendTelegram khong co timeout rieng). true = da gui. */
function tell(text) {
  let timer;
  return Promise.race([
    sendTelegram(text).then(() => true, () => false),
    new Promise((ok) => { timer = setTimeout(() => ok(false), TELEGRAM_TIMEOUT_MS); }),
  ]).finally(() => clearTimeout(timer));
}

/** Viec sau khi da tra 200: don dep phien nguoi co ma, cap nhat so dem, bao Telegram, xoa nhat ky cu. Khong nem loi. */
export async function afterEvent(webhookId, s, now = Date.now()) {
  let released = false;
  const m = s.machine;
  if (m && s.ours) {
    // Phien nguoi co ma bi tam dung vi ranh -> xoa luon (goi Free chi 1 may dung chung, khong de giu slot)
    if (s.type === "sandbox.suspended" && isPhone(m)) released = await releaseFromWebhook(m, `webhook:${s.reason || "suspended"}`, now);
    if (["sandbox.deleted", "sandbox.error"].includes(s.type) && (isPhone(m) || isEmulator(m))) {
      await Promise.all([recordStop(m.id, now), isPhone(m) ? recordSessionStop(m.id, s.type === "sandbox.error" ? "error" : "deleted", now) : null]);
    }
  }
  let notified = false;
  if (shouldNotify(s) || released) notified = await tell(formatTelegram(s, { released }));
  await events(async (c) => {
    if (notified) await c.execute({ sql: "UPDATE instabox_events SET notified = 1 WHERE webhook_id = ?", args: [webhookId] });
    await c.execute({ sql: "DELETE FROM instabox_events WHERE received_at < ?", args: [now - KEEP_DAYS * 86_400_000] });
  });
  return { released, notified };
}

// ---------------------------------------------------------------------------- xu ly 1 request
/**
 * Xu ly webhook: { status, body }. `defer(fn)` chay viec cham sau khi tra loi (route dung next/server after()).
 * Thu tu: chua cau hinh 503 -> qua lon 413 -> sai chu ky 401 -> JSON hong 400 -> trung 200 -> moi 200.
 */
export async function processWebhook({ rawBody, headers, now = Date.now(), defer = (fn) => fn() }) {
  const keys = webhookKeys();
  if (!keys.length) return { status: 503, body: { error: "INSTABOX_WEBHOOK_SECRET chưa đặt", code: "not_configured" } };
  if (Buffer.byteLength(rawBody || "", "utf8") > MAX_BODY_BYTES) return { status: 413, body: { error: "payload quá lớn", code: "too_large" } };
  const h = (k) => (typeof headers.get === "function" ? headers.get(k) : headers[k]) || "";
  const id = h("webhook-id");
  const v = verifySignature({ id, timestamp: h("webhook-timestamp"), signature: h("webhook-signature"), body: rawBody }, keys, Math.floor(now / 1000));
  if (!v.ok) return { status: 401, body: { error: "chữ ký không hợp lệ", code: v.reason } };
  let evt;
  try {
    evt = JSON.parse(rawBody);
  } catch {
    return { status: 400, body: { error: "JSON không hợp lệ", code: "bad_json" } };
  }
  const s = summarizeEvent(evt);
  const fresh = await recordEvent(id, s, now);
  if (fresh === false || (fresh === null && seenBefore(id, now))) return { status: 200, body: { ok: true, duplicate: true } };
  defer(() => afterEvent(id, s, now).catch(() => {}));
  return { status: 200, body: { ok: true, type: s.type } };
}
