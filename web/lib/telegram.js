// Telegram Bot API dung chung cho dang nhap thanh vien, thong bao thanh toan VIP va webhook.
// CHI chay phia server: token bot / secret webhook khong bao gio ra trinh duyet.
import "server-only";
import crypto from "node:crypto";

const API = (process.env.TELEGRAM_API_URL || "https://api.telegram.org").replace(/\/+$/, "");
const TIMEOUT_MS = 8000;

export const botToken = () => String(process.env.TELEGRAM_BOT_TOKEN || "").trim();

/** Chat ID cua admin (nguoi duy nhat bam duoc nut Duyet / Tu choi). */
export const adminTelegramId = () =>
  String(process.env.ADMIN_TELEGRAM_ID || process.env.ADMIN_CHAT_ID || "").split(",")[0].trim();

/**
 * Secret cho header X-Telegram-Bot-Api-Secret-Token (Telegram gui kem MOI update toi webhook).
 * Uu tien TELEGRAM_WEBHOOK_SECRET; neu khong dat thi suy ra tu bot token (HMAC) -> khong can them secret,
 * va workflow deploy tinh ra dung gia tri nay khi goi setWebhook.
 * Chi gom [A-Za-z0-9_-] (yeu cau cua Telegram).
 */
export function webhookSecret() {
  const explicit = String(process.env.TELEGRAM_WEBHOOK_SECRET || "").trim();
  if (explicit) return explicit;
  const token = botToken();
  if (!token) return "";
  return crypto.createHmac("sha256", token).update("tocvinhuni-telegram-webhook").digest("hex");
}

/** So sanh hang so thoi gian (khong lo do dai / vi tri ky tu sai qua thoi gian phan hoi). */
export function safeEqual(a, b) {
  const x = crypto.createHash("sha256").update(String(a ?? "")).digest();
  const y = crypto.createHash("sha256").update(String(b ?? "")).digest();
  return crypto.timingSafeEqual(x, y);
}

export class TelegramError extends Error {
  constructor(method, status, description) {
    super(`Telegram ${method}: ${description}`);
    this.method = method;
    this.status = status;
    this.description = description;
  }
}

/** Goi 1 method Bot API. Loi -> TelegramError (thong bao KHONG chua token). */
export async function tg(method, payload = {}) {
  const token = botToken();
  if (!token) throw new TelegramError(method, 0, "Thiếu TELEGRAM_BOT_TOKEN");
  let res;
  try {
    res = await fetch(`${API}/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new TelegramError(method, 0, err?.name === "TimeoutError" ? "không phản hồi" : "không kết nối được");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new TelegramError(method, res.status, String(data.description || `HTTP ${res.status}`).slice(0, 200));
  }
  return data.result;
}

let botCache = null; // { username, at }

/** Username cua bot (de tao link t.me/<bot>?start=...). TELEGRAM_BOT_USERNAME hoac getMe (cache 1 gio). */
export async function botUsername() {
  const explicit = String(process.env.TELEGRAM_BOT_USERNAME || "").replace(/^@/, "").trim();
  if (explicit) return explicit;
  if (botCache && Date.now() - botCache.at < 3_600_000) return botCache.username;
  const me = await tg("getMe");
  botCache = { username: String(me?.username || ""), at: Date.now() };
  return botCache.username;
}

/** Username bot KHONG cho mang: env hoac cache (getMe chay nen de lan sau co). Chua co -> "". */
export function peekBotUsername() {
  const explicit = String(process.env.TELEGRAM_BOT_USERNAME || "").replace(/^@/, "").trim();
  if (explicit) return explicit;
  if (botCache && Date.now() - botCache.at < 3_600_000) return botCache.username;
  if (botToken()) botUsername().catch(() => {});
  return "";
}

/** Escape cho parse_mode HTML. */
export const html = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export const fmtVnd = (n) => `${Number(n || 0).toLocaleString("vi-VN")}đ`;

export const fmtDate = (ms) =>
  new Date(Number(ms)).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour12: false, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Trang thai webhook (cho app He thong): url hien tai, so update ton, loi gan nhat. Khong tra secret. */
export async function webhookStatus(expectedUrl) {
  if (!botToken()) return { configured: false, ok: false, error: "Thiếu TELEGRAM_BOT_TOKEN" };
  try {
    const info = await tg("getWebhookInfo");
    const url = String(info?.url || "");
    const lastError = info?.last_error_date && Date.now() / 1000 - info.last_error_date < 86_400 ? String(info.last_error_message || "") : "";
    const matches = Boolean(url) && (!expectedUrl || url === expectedUrl);
    return {
      configured: true,
      ok: matches && !lastError,
      url,
      pending: Number(info?.pending_update_count || 0),
      error: !url
        ? "Chưa đặt webhook – chạy lại workflow “Deploy to Vercel” (bước Telegram webhook)."
        : !matches ? `Webhook đang trỏ tới URL khác (${url.slice(0, 80)})` : lastError ? `Lỗi gần nhất: ${lastError.slice(0, 160)}` : "",
    };
  } catch (err) {
    return { configured: true, ok: false, error: err instanceof TelegramError ? err.message : "Không kết nối được Telegram" };
  }
}
