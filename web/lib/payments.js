// Nang cap VIP bang chuyen khoan ngan hang (VietQR) + admin duyet qua Telegram. CHI chay phia server.
//
// Luong:
//  1. Thanh vien bam "Tao ma thanh toan" -> createPaymentRequest(): luu payment_requests (pending), tao anh
//     VietQR (img.vietqr.io: so tien + noi dung NAPVIP_<user_id> dien san) va nhan tin cho admin kem 2 nut
//     inline "Duyet" (approve_<id>) / "Tu choi" (reject_<id>).
//  2. Admin kiem tra app BIDV da nhan tien -> bam nut -> Telegram goi /api/telegram/webhook -> decidePayment().
//  3. Duyet: payment_requests.status = completed + users.role = 'vip' (is_vip = 1), vip_expires_at = (han cu neu con) + 30 ngay.
import "server-only";
import { db } from "./db";
import { MemberError, ensureMemberSchema, getUser, isVipActive, shortId } from "./members";
import { TelegramError, adminTelegramId, fmtDate, fmtVnd, html, tg } from "./telegram";

const DAY_MS = 86_400_000;
const REUSE_PENDING_MS = 3 * DAY_MS; // yeu cau pending con moi -> dung lai (khong nhan tin admin lan nua)
const USER_DAILY_CAP = 5; // so yeu cau moi toi da / thanh vien / 24 gio
const GLOBAL_HOURLY_CAP = 40; // so yeu cau moi toi da / gio tren toan he thong
const BANK_NAMES = { BIDV: "BIDV", 970418: "BIDV" };

const int = (v, def, min, max) => {
  const n = Number(String(v ?? "").replace(/[^\d]/g, ""));
  return Number.isFinite(n) && n >= min && n <= max ? Math.trunc(n) : def;
};

// Ten chu tai khoan: VietQR / ngan hang dung chu IN HOA khong dau
const asciiUpper = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "D")
  .replace(/[^A-Za-z0-9 ]/g, " ").replace(/\s+/g, " ").trim().toUpperCase();

/** Cau hinh tu bien moi truong (server). Thieu so tai khoan / ten -> configured = false. */
export function paymentConfig() {
  const bankId = String(process.env.BANK_ID || "BIDV").replace(/[^A-Za-z0-9]/g, "") || "BIDV";
  const accountNo = String(process.env.BANK_ACCOUNT_NO || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 32);
  const accountName = asciiUpper(process.env.BANK_ACCOUNT_NAME).slice(0, 60);
  return {
    configured: Boolean(accountNo && accountName),
    bankId,
    bankName: String(process.env.BANK_NAME || BANK_NAMES[bankId.toUpperCase()] || bankId).slice(0, 40),
    accountNo,
    accountName,
    amount: int(process.env.VIP_PRICE_VND, 50_000, 2_000, 50_000_000),
    days: int(process.env.VIP_DAYS, 30, 1, 366),
  };
}

/** Thong tin cong khai cho trang /pricing (KHONG co so tai khoan - chi hien sau khi tao ma). */
export function publicPlan() {
  const c = paymentConfig();
  return { configured: c.configured, amount: c.amount, days: c.days, bankName: c.bankName };
}

export const transferContent = (userId) => `NAPVIP_${userId}`;

/** Link anh VietQR dong (Quick Link cua vietqr.io - khong can API key): co san so tien + noi dung chuyen khoan. */
export function vietQrUrl(config, amount, content) {
  const url = new URL(`https://img.vietqr.io/image/${encodeURIComponent(config.bankId)}-${encodeURIComponent(config.accountNo)}-compact2.png`);
  url.searchParams.set("amount", String(amount));
  url.searchParams.set("addInfo", content);
  url.searchParams.set("accountName", config.accountName);
  return url.href;
}

const rowToRequest = (r) => r && ({
  id: String(r.id),
  user_id: String(r.user_id),
  amount: Number(r.amount),
  status: String(r.status),
  content: String(r.content),
  created_at: Number(r.created_at),
  decided_at: r.decided_at == null ? null : Number(r.decided_at),
  tg_message_id: r.tg_message_id == null ? null : Number(r.tg_message_id),
});

const COLUMNS = "id, user_id, amount, status, content, created_at, decided_at, tg_message_id";

export async function getPaymentRequest(id) {
  await ensureMemberSchema();
  const r = await db().execute({ sql: `SELECT ${COLUMNS} FROM payment_requests WHERE id = ?`, args: [id] });
  return rowToRequest(r.rows[0]);
}

/** Yeu cau gan nhat cua thanh vien (hien trang thai tren /pricing). */
export async function latestRequest(userId) {
  await ensureMemberSchema();
  const r = await db().execute({
    sql: `SELECT ${COLUMNS} FROM payment_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`,
    args: [userId],
  });
  return rowToRequest(r.rows[0]);
}

/** Ban gui ve trinh duyet: yeu cau + anh QR (anh chi tao lai khi con pending). */
export function publicRequest(req, config = paymentConfig()) {
  if (!req) return null;
  const pending = req.status === "pending";
  return {
    id: req.id,
    amount: req.amount,
    content: req.content,
    status: req.status,
    createdAt: req.created_at,
    decidedAt: req.decided_at,
    qr: pending && config.configured
      ? { url: vietQrUrl(config, req.amount, req.content), bankName: config.bankName, accountNo: config.accountNo, accountName: config.accountName }
      : null,
  };
}

function adminMessage(req, user, config) {
  const who = user.username ? `@${user.username}` : "(không có username)";
  return [
    "💎 <b>Yêu cầu nâng cấp VIP</b>",
    "",
    `Mã yêu cầu: <code>${html(req.id)}</code>`,
    `Khách: ${html(who)} · Telegram ID <code>${html(user.telegram_id)}</code>`,
    `User ID: <code>${html(user.id)}</code>${isVipActive(user) ? ` · đang VIP tới ${html(fmtDate(user.vip_expires_at))}` : ""}`,
    `Số tiền: <b>${html(fmtVnd(req.amount))}</b> → ${html(config.bankName)} ${html(config.accountNo)}`,
    `Nội dung CK: <code>${html(req.content)}</code>`,
    `Tạo lúc: ${html(fmtDate(req.created_at))}`,
    "",
    `Kiểm tra app ngân hàng đã nhận đúng số tiền + nội dung rồi bấm <b>Duyệt</b> (+${config.days} ngày VIP).`,
  ].join("\n");
}

/**
 * Tao (hoac dung lai) yeu cau thanh toan cho thanh vien. Gioi han chong spam:
 *  - dang co yeu cau pending (< 3 ngay) -> tra lai yeu cau do, KHONG nhan tin admin lan nua
 *  - toi da 5 yeu cau moi / thanh vien / 24h, 40 yeu cau moi / gio toan he thong
 * Nhan tin admin that bai -> xoa yeu cau vua tao (khach thu lai), tra MemberError 502.
 */
export async function createPaymentRequest(user, ip) {
  const config = paymentConfig();
  if (!config.configured) throw new MemberError(503, "Chưa cấu hình tài khoản nhận tiền (BANK_ACCOUNT_NO / BANK_ACCOUNT_NAME).");
  if (!adminTelegramId()) throw new MemberError(503, "Chưa cấu hình ADMIN_TELEGRAM_ID để duyệt thanh toán.");
  await ensureMemberSchema();
  const now = Date.now();

  const [pending, mine, global] = await db().batch([
    { sql: `SELECT ${COLUMNS} FROM payment_requests WHERE user_id = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1`, args: [user.id] },
    { sql: "SELECT COUNT(*) AS n FROM payment_requests WHERE user_id = ? AND created_at > ?", args: [user.id, now - DAY_MS] },
    { sql: "SELECT COUNT(*) AS n FROM payment_requests WHERE created_at > ?", args: [now - 3_600_000] },
  ], "read");

  const current = rowToRequest(pending.rows[0]);
  if (current && now - current.created_at < REUSE_PENDING_MS) return { request: current, reused: true, config };
  if (Number(mine.rows[0]?.n || 0) >= USER_DAILY_CAP) {
    throw new MemberError(429, `Bạn đã tạo ${USER_DAILY_CAP} mã trong 24 giờ – thử lại sau.`, { retryAfter: 3600 });
  }
  if (Number(global.rows[0]?.n || 0) >= GLOBAL_HOURLY_CAP) {
    throw new MemberError(429, "Hệ thống đang nhận quá nhiều yêu cầu – thử lại sau ít phút.", { retryAfter: 600 });
  }

  const req = {
    id: shortId(), user_id: user.id, amount: config.amount, status: "pending",
    content: transferContent(user.id), created_at: now, decided_at: null, tg_message_id: null,
  };
  await db().batch([
    // Yeu cau pending qua cu cua chinh thanh vien nay -> het han (moi nguoi chi 1 yeu cau pending)
    { sql: "UPDATE payment_requests SET status = 'expired', decided_at = ? WHERE user_id = ? AND status = 'pending'", args: [now, user.id] },
    {
      sql: "INSERT INTO payment_requests (id, user_id, amount, status, content, created_at, ip) VALUES (?, ?, ?, 'pending', ?, ?, ?)",
      args: [req.id, req.user_id, req.amount, req.content, now, String(ip || "").slice(0, 64)],
    },
  ], "write");

  try {
    const msg = await tg("sendMessage", {
      chat_id: adminTelegramId(),
      text: adminMessage(req, user, config),
      parse_mode: "HTML",
      disable_web_page_preview: true,
      reply_markup: {
        inline_keyboard: [[
          { text: "✅ Duyệt", callback_data: `approve_${req.id}` },
          { text: "❌ Từ chối", callback_data: `reject_${req.id}` },
        ]],
      },
    });
    req.tg_message_id = Number(msg?.message_id) || null;
    if (req.tg_message_id) {
      await db().execute({ sql: "UPDATE payment_requests SET tg_message_id = ? WHERE id = ?", args: [req.tg_message_id, req.id] });
    }
  } catch (err) {
    await db().execute({ sql: "DELETE FROM payment_requests WHERE id = ?", args: [req.id] }).catch(() => {});
    const detail = err instanceof TelegramError ? err.description : "lỗi không xác định";
    console.error(`[payment] notify admin: ${detail}`);
    throw new MemberError(502, `Không gửi được thông báo cho admin qua Telegram (${detail}) – thử lại sau.`);
  }
  return { request: req, reused: false, config };
}

/**
 * Admin bam nut tren Telegram. Nguyen tu + idempotent: chi request dang pending moi doi trang thai
 * (bam 2 lan / 2 thiet bi cung luc -> chi 1 lan cong ngay VIP).
 * Tra { ok, already?, request, user }.
 */
export async function decidePayment(id, action, adminId) {
  await ensureMemberSchema();
  const req = await getPaymentRequest(id);
  if (!req) return { ok: false, notFound: true };
  if (req.status !== "pending" && req.status !== "expired") return { ok: false, already: true, request: req, user: await getUser(req.user_id) };

  const now = Date.now();
  const { days } = paymentConfig();
  let changed = 0;
  if (action === "approve") {
    // changes() = so dong cua cau UPDATE ngay truoc trong CUNG transaction -> chi cong VIP khi vua duyet thanh cong
    const [upd] = await db().batch([
      {
        sql: "UPDATE payment_requests SET status = 'completed', decided_at = ?, decided_by = ? WHERE id = ? AND status IN ('pending', 'expired')",
        args: [now, String(adminId), id],
      },
      {
        sql: `UPDATE users SET role = 'vip', is_vip = 1, vip_expires_at = MAX(COALESCE(vip_expires_at, 0), ?) + ?, updated_at = ?
              WHERE id = ? AND changes() > 0`,
        args: [now, days * DAY_MS, now, req.user_id],
      },
    ], "write");
    changed = upd.rowsAffected;
  } else {
    const upd = await db().execute({
      sql: "UPDATE payment_requests SET status = 'rejected', decided_at = ?, decided_by = ? WHERE id = ? AND status IN ('pending', 'expired')",
      args: [now, String(adminId), id],
    });
    changed = upd.rowsAffected;
  }
  const fresh = await getPaymentRequest(id);
  const user = await getUser(req.user_id);
  return { ok: changed > 0, already: changed === 0, request: fresh, user };
}

/** Han VIP de hien thi (vd. "05/01/2027 14:30"). */
export const vipUntilText = (user) => (user?.vip_expires_at ? fmtDate(user.vip_expires_at) : "");
