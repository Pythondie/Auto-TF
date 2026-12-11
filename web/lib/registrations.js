// Dang ky tai khoan qua Telegram + ADMIN DUYET. CHI chay phia server.
//
// Luong:
//  1. Nguoi dung dang nhap Telegram tren /tai-khoan (deep link + khop ma so, lib/members) -> tai khoan 'pending'.
//  2. notifyRegistration(): nhan tin cho admin kem 2 nut "Duyet" (reg_a_<id>) / "Tu choi" (reg_r_<id>)
//     - toi da 1 tin / tai khoan / 24 gio (claimRegistrationNotice nguyen tu).
//  3. Admin bam nut -> /api/telegram/webhook -> lib/telegram-bot -> decideRegistration() + nhan tin cho thanh vien.
//     Tin cua admin doi sang ket qua + 1 nut dao nguoc (Thu hoi / Duyet lai) -> sua quyet dinh bat cu luc nao.
import "server-only";
import { claimRegistrationNotice, releaseRegistrationNotice } from "./members";
import { siteOrigin } from "./site";
import { adminTelegramId, fmtDate, html, tg } from "./telegram";

export const REG_CALLBACK_RE = /^reg_(a|r)_([A-Z2-9]{8})$/;

export const accountUrl = () => `${siteOrigin()}/tai-khoan`;

const who = (user) => (user.username ? `@${user.username}` : "(không có username)");

/** Nut cho tin nhan admin theo trang thai hien tai. */
export function registrationKeyboard(user) {
  if (user.status === "approved") return { inline_keyboard: [[{ text: "↩️ Thu hồi duyệt", callback_data: `reg_r_${user.id}` }]] };
  if (user.status === "rejected") return { inline_keyboard: [[{ text: "✅ Duyệt lại", callback_data: `reg_a_${user.id}` }]] };
  return { inline_keyboard: [[
    { text: "✅ Duyệt", callback_data: `reg_a_${user.id}` },
    { text: "❌ Từ chối", callback_data: `reg_r_${user.id}` },
  ]] };
}

const STATUS_LINE = { approved: "✅ <b>ĐÃ DUYỆT</b>", rejected: "❌ <b>ĐÃ TỪ CHỐI</b>", pending: "⏳ <b>ĐANG CHỜ DUYỆT</b>" };

/** Noi dung tin nhan admin (dung lai khi sua tin sau quyet dinh). */
export function registrationText(user, { device = "", ip = "" } = {}) {
  return [
    "🆕 <b>Yêu cầu đăng ký tài khoản</b>",
    "",
    `Telegram: ${html(who(user))} · ID <code>${html(user.telegram_id || "")}</code>`,
    `User ID: <code>${html(user.id)}</code>`,
    user.created_at ? `Tạo lúc: ${html(fmtDate(user.created_at))}` : "",
    device || ip ? `Thiết bị: ${html(device || "không rõ")}${ip ? ` · IP <code>${html(ip)}</code>` : ""}` : "",
    "",
    "Được duyệt → thành viên lưu được dữ liệu lên Cloud. Không duyệt → vẫn dùng mọi tính năng, dữ liệu chỉ nằm trên trình duyệt.",
    "",
    STATUS_LINE[user.status] || STATUS_LINE.pending,
  ].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");
}

/**
 * Bao admin co tai khoan cho duyet (khong nem loi - dang nhap van thanh cong khi Telegram loi).
 * @returns {Promise<boolean>} true = da gui tin
 */
export async function notifyRegistration(user, meta = {}) {
  const admin = adminTelegramId();
  if (!admin || !user || user.status !== "pending") return false;
  let claimed = false;
  try {
    claimed = await claimRegistrationNotice(user.id);
    if (!claimed) return false;
    await tg("sendMessage", {
      chat_id: admin, text: registrationText(user, meta), parse_mode: "HTML",
      disable_web_page_preview: true, reply_markup: registrationKeyboard(user),
    });
    return true;
  } catch (err) {
    console.warn(`[registration] notify ${user.id}: ${err?.message || err}`);
    if (claimed) await releaseRegistrationNotice(user.id).catch(() => {});
    return false;
  }
}

/** Tin gui cho thanh vien sau khi admin quyet dinh. */
export function memberDecisionText(user) {
  if (user.status === "approved") {
    return [
      "🎉 <b>Tài khoản của bạn đã được duyệt!</b>",
      "",
      "Từ giờ dữ liệu (phim, kênh, bookmark, lịch sử, giao diện) được lưu lên Cloud và dùng lại trên mọi thiết bị khi đăng nhập.",
      "",
      `Mở ${html(accountUrl())} để bắt đầu.`,
    ].join("\n");
  }
  return [
    "ℹ️ Tài khoản của bạn chưa được duyệt.",
    "Bạn vẫn dùng được mọi tính năng của website – dữ liệu chỉ lưu trên trình duyệt đang dùng.",
    "Cần hỗ trợ: /hotro &lt;nội dung&gt;",
  ].join("\n");
}
