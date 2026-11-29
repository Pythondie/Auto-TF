// Xu ly update Telegram nhan qua webhook (/api/telegram/webhook). CHI chay phia server.
//   - callback_query "approve_<id>" / "reject_<id>"  : admin duyet / tu choi yeu cau nang cap VIP
//   - "/start <token>"                               : xac nhan dang nhap tu trang /pricing (deep link)
//   - "/start", "/vip"                               : huong dan / xem han VIP
import "server-only";
import { linkLoginToken, getUserByTelegram, isVipActive } from "./members";
import { decidePayment, vipUntilText } from "./payments";
import { siteOrigin } from "./site";
import { adminTelegramId, fmtVnd, html, tg } from "./telegram";

const CALLBACK_RE = /^(approve|reject)_([A-Z2-9]{8})$/;

const send = (chatId, text, extra = {}) =>
  tg("sendMessage", { chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true, ...extra });

/** Gui tin nhung KHONG de loi Telegram (vd. khach da chan bot) lam hong ca luong xu ly. */
async function trySend(chatId, text, extra) {
  try {
    await send(chatId, text, extra);
    return true;
  } catch (err) {
    console.warn(`[telegram] sendMessage ${String(chatId).slice(-4)}: ${err.message}`);
    return false;
  }
}

const pricingUrl = () => `${siteOrigin()}/pricing`;

const STATUS_TEXT = { completed: "✅ ĐÃ DUYỆT", rejected: "❌ ĐÃ TỪ CHỐI", expired: "⌛ HẾT HẠN", pending: "⏳ ĐANG CHỜ" };

async function onCallback(cb) {
  const answer = (text, alert = false) => tg("answerCallbackQuery", { callback_query_id: cb.id, text, show_alert: alert }).catch(() => {});
  const m = CALLBACK_RE.exec(String(cb.data || ""));
  if (!m) return answer("Nút không hợp lệ.");
  // CHI admin duoc duyet (ke ca khi tin nhan bi chuyen tiep cho nguoi khac)
  if (!adminTelegramId() || String(cb.from?.id) !== adminTelegramId()) return answer("Bạn không có quyền duyệt thanh toán.", true);

  const [, action, id] = m;
  let result;
  try {
    result = await decidePayment(id, action, cb.from.id);
  } catch (err) {
    console.error(`[telegram] decide ${id}: ${err?.message || err}`);
    return answer("Lỗi cơ sở dữ liệu – bấm lại sau ít giây.", true);
  }
  if (result.notFound) return answer("Không tìm thấy yêu cầu này.", true);

  const { request, user } = result;
  const until = vipUntilText(user);
  const status = STATUS_TEXT[request.status] || request.status;
  const note = request.status === "completed" && until ? ` · VIP tới ${until}` : "";

  // Cap nhat tin nhan goc: them dong ket qua, bo 2 nut (khong bam lai duoc)
  const original = cb.message?.text ? html(cb.message.text) : `Yêu cầu ${html(id)}`;
  if (cb.message?.chat?.id && cb.message?.message_id) {
    await tg("editMessageText", {
      chat_id: cb.message.chat.id,
      message_id: cb.message.message_id,
      text: `${original}\n\n<b>${html(status)}</b>${html(note)}`,
      parse_mode: "HTML",
      disable_web_page_preview: true,
      reply_markup: { inline_keyboard: [] },
    }).catch(() => {});
  }

  if (result.already) return answer(`Yêu cầu đã được xử lý trước đó (${status}).`);

  if (user?.telegram_id) {
    if (request.status === "completed") {
      await trySend(user.telegram_id, [
        "🎉 <b>Chúc mừng! Bạn đã trở thành VIP của Tộc vinhuni.</b>",
        "",
        `Cảm ơn bạn đã ủng hộ (${html(fmtVnd(request.amount))}). VIP có hiệu lực tới <b>${html(until)}</b>.`,
        "",
        "Quyền lợi đã mở khoá:",
        "• Đồng bộ dữ liệu Cloud trên mọi thiết bị",
        "• Xem phim 1080p / 4K + Picture-in-Picture",
        "• Phòng xem phim chung (Watch Party)",
        "• Trạm Game cổ điển /arcade",
        "• Tự chỉnh màu giao diện /settings/theme",
        "",
        `Mở ${html(pricingUrl())} để bắt đầu.`,
      ].join("\n"));
    } else if (request.status === "rejected") {
      await trySend(user.telegram_id, [
        "⚠️ Yêu cầu nâng cấp VIP chưa được duyệt.",
        `Mã yêu cầu: <code>${html(request.id)}</code> · nội dung CK <code>${html(request.content)}</code>.`,
        "Nếu bạn đã chuyển khoản, hãy liên hệ admin kèm ảnh biên lai và mã yêu cầu ở trên để được kiểm tra lại.",
      ].join("\n"));
    }
  }
  return answer(request.status === "completed" ? `Đã duyệt · VIP tới ${until}` : "Đã từ chối yêu cầu.");
}

async function onMessage(msg) {
  if (msg.chat?.type !== "private" || !msg.from || msg.from.is_bot) return;
  const text = String(msg.text || "").trim();
  const chatId = msg.chat.id;
  const isAdmin = adminTelegramId() && String(msg.from.id) === adminTelegramId();

  if (text.startsWith("/start")) {
    const payload = text.split(/\s+/)[1] || "";
    if (payload) {
      const linked = await linkLoginToken(payload, msg.from);
      await trySend(chatId, linked
        ? "✅ <b>Đã xác nhận đăng nhập Tộc vinhuni.</b>\nQuay lại trình duyệt – trang sẽ tự đăng nhập trong vài giây.\n\nKhông phải bạn bấm? Bỏ qua tin nhắn này (phiên chỉ mở trên trình duyệt đã tạo link)."
        : "⌛ Link đăng nhập đã hết hạn hoặc đã dùng. Mở lại trang /pricing và bấm “Đăng nhập bằng Telegram” để tạo link mới.");
      return;
    }
    await trySend(chatId, [
      "👋 <b>Bot Tộc vinhuni</b>",
      "",
      `Nâng cấp VIP: mở ${html(pricingUrl())} → “Đăng nhập bằng Telegram” → “Tạo mã thanh toán”.`,
      "Lệnh: /vip – xem hạn VIP của bạn.",
    ].join("\n"));
    return;
  }

  if (text.startsWith("/vip")) {
    const user = await getUserByTelegram(msg.from.id);
    await trySend(chatId, !user
      ? `Bạn chưa có tài khoản. Đăng nhập tại ${html(pricingUrl())}.`
      : isVipActive(user)
        ? `💎 Bạn đang là VIP tới <b>${html(vipUntilText(user))}</b> (User ID <code>${html(user.id)}</code>).`
        : `Tài khoản <code>${html(user.id)}</code> chưa có VIP. Nâng cấp tại ${html(pricingUrl())}.`);
    return;
  }

  // Bot dang o che do webhook: lenh /scan cua bot OSINT chi chay khi workflow "OSINT Telegram Bot" dang poll
  if (isAdmin && text.startsWith("/scan")) {
    await trySend(chatId, "🛡️ Bot OSINT chỉ nhận /scan khi workflow <b>OSINT Telegram Bot</b> đang chạy (Actions → Run workflow, chế độ poll). Chạy workflow rồi gửi lại lệnh; webhook thanh toán tự khôi phục khi bot OSINT dừng.");
  }
}

/** Xu ly 1 update (loi duoc ghi log; webhook van tra 200 de Telegram khong gui lai lien tuc). */
export async function handleUpdate(update) {
  if (update?.callback_query) return onCallback(update.callback_query);
  if (update?.message) return onMessage(update.message);
  return undefined;
}
