// Khung nhan webhook thanh toan (TAT mac dinh). Quyen gop van mien phi; tu Task 47 co them goi "Canh bao gia Pro"
// (lib/alerts) thanh toan bang VietQR vao CUNG tai khoan quyen gop voi noi dung "ATF <ma don>".
// Muc dich: noi 1 dich vu bao bien dong so du (generic JSON) -> don Pro tu kich hoat; khong bat thi admin xac nhan tay qua bot.
//
//   - TAT mac dinh: PAYMENT_WEBHOOK_ENABLED khac "1" -> route tra 404 (nhu khong ton tai), khong doc body, khong ghi DB.
//   - Xac thuc: token tinh (header Authorization: Bearer / x-webhook-token) va/hoac chu ky HMAC-SHA256 hex cua raw body
//     (header x-signature, tuy chon tien to "sha256="). So sanh hang thoi gian. Thieu ca 2 bien -> coi nhu chua cau hinh.
//   - Truong chuan hoa: transactionId, amount (VND, so nguyen > 0), description (noi dung CK), timestamp (ISO).
//   - Noi dung CK -> userId / orderId (parseMemo). Giu dinh dang cu NAPVIP_<userId> (dinh danh khong doi).
//   - Ghi nhat ky IDEMPOTENT: bang payment_log, UNIQUE (provider, transaction_id) -> INSERT OR IGNORE; goi lai = duplicate.
//   - Giao dich MOI (khong trung) co ma don -> goi onNew (route truyen lib/alerts onPayment: kiem tra so tien roi kich hoat Pro).
//
// Module thuan: SqlExecutor truyen tu ngoai (Turso o server, node:sqlite trong kiem thu); crypto la node:crypto.
import { createHmac, timingSafeEqual } from "node:crypto";
import type { SqlExecutor } from "@/lib/data/snapshot";

export interface PaymentEvent {
  transactionId: string;
  amount: number;
  description: string;
  timestamp: string;
}

export interface Memo {
  userId: string | null;
  orderId: string | null;
}

export interface WebhookRequestLike {
  headers: { get(name: string): string | null };
  rawBody: string;
}

/** 1 cong thanh toan / dich vu bao so du. verify: xac thuc request; parse: chuan hoa body -> PaymentEvent. */
export interface PaymentProvider {
  id: string;
  verify(req: WebhookRequestLike): boolean;
  parse(body: unknown): PaymentEvent | null;
}

export type Env = Record<string, string | undefined>;

export const MAX_BODY_BYTES = 32 * 1024; // = gioi han chung cua middleware

// ---------------------------------------------------------------- cau hinh
/** Bat khi PAYMENT_WEBHOOK_ENABLED = "1" VA co it nhat 1 bi mat (token >= 24 ky tu hoac secret HMAC >= 32 ky tu). */
export function paymentEnabled(env: Env = process.env): boolean {
  return env.PAYMENT_WEBHOOK_ENABLED === "1" && Boolean(webhookToken(env) || webhookSecret(env));
}

const webhookToken = (env: Env) => {
  const v = String(env.PAYMENT_WEBHOOK_TOKEN || "").trim();
  return v.length >= 24 ? v : "";
};
const webhookSecret = (env: Env) => {
  const v = String(env.PAYMENT_WEBHOOK_SECRET || "").trim();
  return v.length >= 32 ? v : "";
};

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

// ---------------------------------------------------------------- noi dung chuyen khoan
const LEGACY_RE = /\bNAPVIP[\s_-]?([A-Z2-9]{8})\b/i; // dinh dang cu (Task 80 da bo VIP) - van nhan dien de doi soat
const ORDER_RE = /\bATF[\s_-]?([A-Z2-9]{8})(?:[\s_-]+U?([A-Z2-9]{8}))?\b/i; // ATF<orderId> [<userId>]

/** Noi dung CK -> { userId, orderId }. Ngan hang hay bo dau "_" / doi hoa thuong -> chap nhan khoang trang, "-", khong dau. */
export function parseMemo(description: string): Memo {
  const text = String(description || "").slice(0, 500);
  const order = text.match(ORDER_RE);
  if (order) return { orderId: order[1].toUpperCase(), userId: order[2] ? order[2].toUpperCase() : null };
  const legacy = text.match(LEGACY_RE);
  if (legacy) return { orderId: null, userId: legacy[1].toUpperCase() };
  return { userId: null, orderId: null };
}

// ---------------------------------------------------------------- chuan hoa su kien
const TX_RE = /^[\x21-\x7e]{1,128}$/;

/** Body JSON bat ky -> PaymentEvent (chap nhan vai ten truong pho bien). Sai / thieu -> null. */
export function normalizeEvent(body: unknown): PaymentEvent | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  const pick = (...keys: string[]) => keys.map((k) => b[k]).find((v) => v !== undefined && v !== null && v !== "");
  const transactionId = String(pick("transactionId", "transaction_id", "id", "referenceCode") ?? "").trim();
  const amountRaw = pick("amount", "transferAmount");
  const amount = typeof amountRaw === "number" ? amountRaw : typeof amountRaw === "string" && /^\d{1,12}$/.test(amountRaw.trim()) ? Number(amountRaw) : NaN;
  const description = String(pick("description", "content", "memo") ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 500);
  const tsRaw = pick("timestamp", "transactionDate", "when");
  const t = typeof tsRaw === "number" ? (tsRaw < 1e12 ? tsRaw * 1000 : tsRaw) : typeof tsRaw === "string" ? Date.parse(tsRaw) : NaN;
  if (!TX_RE.test(transactionId)) return null;
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;
  if (!Number.isFinite(t)) return null;
  return { transactionId, amount, description, timestamp: new Date(t).toISOString() };
}

// ---------------------------------------------------------------- provider mac dinh (token / HMAC chung)
/**
 * Provider chung: dung duoc voi dich vu gui JSON + header bi mat. Neu dat ca token lan secret thi phai dung CA HAI.
 * Them cong cu the (vd. dinh dang rieng) = viet provider moi cung interface, khong sua route.
 */
export function genericProvider(env: Env = process.env): PaymentProvider {
  const token = webhookToken(env);
  const secret = webhookSecret(env);
  return {
    id: "generic",
    verify(req) {
      if (!token && !secret) return false;
      if (token) {
        const auth = req.headers.get("authorization") || "";
        const given = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : (req.headers.get("x-webhook-token") || "").trim();
        if (!given || !safeEqual(given, token)) return false;
      }
      if (secret) {
        const sig = (req.headers.get("x-signature") || "").trim().replace(/^sha256=/i, "").toLowerCase();
        if (!/^[0-9a-f]{64}$/.test(sig)) return false;
        const want = createHmac("sha256", secret).update(req.rawBody, "utf8").digest("hex");
        if (!safeEqual(sig, want)) return false;
      }
      return true;
    },
    parse: normalizeEvent,
  };
}

// ---------------------------------------------------------------- nhat ky idempotent
export const PAYMENT_LOG_SCHEMA: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS payment_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    provider TEXT NOT NULL,
    transaction_id TEXT NOT NULL,
    amount INTEGER NOT NULL,
    description TEXT NOT NULL,
    paid_at TEXT NOT NULL,
    user_id TEXT,
    order_id TEXT,
    received_at INTEGER NOT NULL,
    UNIQUE (provider, transaction_id)
  )`,
];

let schemaReady: Promise<void> | null = null;
export async function ensurePaymentSchema(exec: SqlExecutor): Promise<void> {
  schemaReady ??= exec.batch(PAYMENT_LOG_SCHEMA.map((sql) => ({ sql, args: [] })), "write").then(() => undefined).catch((err) => {
    schemaReady = null;
    throw err;
  });
  return schemaReady;
}
/** Chi dung trong kiem thu (moi DB trong bo nho can tao bang lai). */
export const resetPaymentSchema = () => { schemaReady = null; };

/** Ghi 1 giao dich. Da co (cung provider + transactionId) -> { duplicate: true }, khong ghi lai. */
export async function logPayment(exec: SqlExecutor, provider: string, ev: PaymentEvent, now: number = Date.now()): Promise<{ duplicate: boolean; memo: Memo }> {
  await ensurePaymentSchema(exec);
  const memo = parseMemo(ev.description);
  const r = await exec.execute({
    sql: `INSERT OR IGNORE INTO payment_log (provider, transaction_id, amount, description, paid_at, user_id, order_id, received_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [provider, ev.transactionId, ev.amount, ev.description, ev.timestamp, memo.userId, memo.orderId, now],
  });
  return { duplicate: (r.rowsAffected ?? 0) === 0, memo };
}

export type WebhookResult =
  | { status: 404; body: { error: string } }
  | { status: 401 | 400 | 413 | 503; body: { error: string } }
  | { status: 200; body: { ok: true; duplicate: boolean } };

/** Toan bo xu ly webhook (route chi boc HTTP). exec null -> 503 (chua co DB, nguon se gui lai). */
export async function handleWebhook(
  req: WebhookRequestLike,
  exec: SqlExecutor | null,
  env: Env = process.env,
  now: number = Date.now(),
  onNew?: (ev: PaymentEvent, memo: Memo) => Promise<unknown>,
): Promise<WebhookResult> {
  if (!paymentEnabled(env)) return { status: 404, body: { error: "Không tìm thấy" } };
  if (Buffer.byteLength(req.rawBody, "utf8") > MAX_BODY_BYTES) return { status: 413, body: { error: "Dữ liệu quá lớn" } };
  const provider = genericProvider(env);
  if (!provider.verify(req)) return { status: 401, body: { error: "Sai chữ ký hoặc token" } };
  let json: unknown;
  try {
    json = JSON.parse(req.rawBody);
  } catch {
    return { status: 400, body: { error: "JSON không hợp lệ" } };
  }
  const ev = provider.parse(json);
  if (!ev) return { status: 400, body: { error: "Thiếu transactionId / amount / timestamp hợp lệ" } };
  if (!exec) return { status: 503, body: { error: "Chưa cấu hình cơ sở dữ liệu" } };
  const { duplicate, memo } = await logPayment(exec, provider.id, ev, now);
  // Loi o buoc kich hoat KHONG lam webhook fail (giao dich da ghi; nguon gui lai se thanh duplicate) -> admin xu ly tay
  if (!duplicate && memo.orderId && onNew) await onNew(ev, memo).catch((err: unknown) => console.error(`[payment] kích hoạt đơn ${memo.orderId} lỗi – ${err instanceof Error ? err.message : String(err)}`));
  return { status: 200, body: { ok: true, duplicate } };
}
