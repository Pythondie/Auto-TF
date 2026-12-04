// Xu ly update Telegram nhan qua webhook (/api/telegram/webhook). CHI chay phia server.
//   - callback_query "approve_<id>" / "reject_<id>"  : admin duyet / tu choi yeu cau nang cap VIP
//   - "/start <token>"                               : yeu cau dang nhap tu trang /pricing (deep link) -> hoi KHOP MA SO
//   - callback_query "lg_<ma|x|ok>_<ref>"             : nguoi dung chon ma so dang hien tren trinh duyet / tu choi
//   - "/start", "/vip"                               : huong dan / xem han VIP
import "server-only";
import { beginLoginConfirm, finishLoginConfirm, getUserByTelegram, isVipActive } from "./members";
import { decidePayment, vipUntilText } from "./payments";
import { siteOrigin } from "./site";
import { adminTelegramId, fmtVnd, html, tg } from "./telegram";

const CALLBACK_RE = /^(approve|reject)_([A-Z2-9]{8})$/;
const LOGIN_CB_RE = /^lg_(\d{2}|x|ok)_([a-f0-9]{32})$/;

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

const LOGIN_RESULT = {
  ok: ["✅ <b>Đã xác nhận đăng nhập.</b> Quay lại trình duyệt – trang tự đăng nhập trong vài giây.", "Đã xác nhận đăng nhập"],
  mismatch: ["⛔ <b>Sai mã số – link đăng nhập đã bị huỷ.</b>\nNếu ai đó gửi link này cho bạn, đó là lừa đảo chiếm tài khoản. Nếu đúng là bạn, tạo link mới trên trang /pricing.", "Sai mã – đã huỷ link"],
  denied: ["🛡️ <b>Đã huỷ yêu cầu đăng nhập.</b> Không ai vào được tài khoản của bạn bằng link này.", "Đã huỷ yêu cầu"],
  expired: ["⌛ Link đăng nhập đã hết hạn / đã dùng. Mở lại trang /pricing để tạo link mới.", "Link đã hết hạn"],
};

async function onLoginCallback(cb, pick, ref) {
  let result = "expired";
  try {
    result = await finishLoginConfirm(ref, pick, cb.from);
  } catch (err) {
    console.error(`[telegram] login confirm: ${err?.message || err}`);
    return tg("answerCallbackQuery", { callback_query_id: cb.id, text: "Lỗi cơ sở dữ liệu – bấm lại sau ít giây.", show_alert: true }).catch(() => {});
  }
  const [text, short] = LOGIN_RESULT[result];
  if (cb.message?.chat?.id && cb.message?.message_id) {
    await tg("editMessageText", {
      chat_id: cb.message.chat.id, message_id: cb.message.message_id, text, parse_mode: "HTML",
      disable_web_page_preview: true, reply_markup: { inline_keyboard: [] },
    }).catch(() => {});
  }
  return tg("answerCallbackQuery", { callback_query_id: cb.id, text: short, show_alert: result === "mismatch" }).catch(() => {});
}

/** Tin nhan hoi xac nhan dang nhap: thiet bi / IP / gio tao link + 3 ma so (1 dung) + "Khong phai toi". */
export function loginConfirmMessage({ ref, choices, info, legacy }) {
  const at = info?.at ? new Date(info.at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh" }) : "";
  const text = [
    "🔐 <b>Yêu cầu đăng nhập Tộc vinhuni</b>",
    "",
    `Thiết bị: <b>${html(info?.device || "không rõ")}</b>`,
    `IP: <code>${html(info?.ip || "không rõ")}</code>${at ? ` · lúc ${html(at)}` : ""}`,
    "",
    legacy ? "Bấm <b>Xác nhận</b> nếu chính bạn vừa bấm “Đăng nhập bằng Telegram” trên trình duyệt." : "Chọn đúng <b>mã số đang hiện trên trình duyệt của bạn</b>:",
    "",
    "⚠️ Chỉ chọn số bạn <b>tự nhìn thấy trên trình duyệt của mình</b>. Ai đó gửi link này cho bạn / bảo bạn chọn số nào (tặng VIP, nhận quà, nhờ bấm hộ…)? Đó là lừa đảo chiếm tài khoản – bấm “Không phải tôi”.",
  ].join("\n");
  const first = legacy ? [{ text: "✅ Xác nhận", callback_data: `lg_ok_${ref}` }] : choices.map((c) => ({ text: c, callback_data: `lg_${c}_${ref}` }));
  return { text, reply_markup: { inline_keyboard: [first, [{ text: "❌ Không phải tôi", callback_data: `lg_x_${ref}` }]] } };
}

async function onCallback(cb) {
  const answer = (text, alert = false) => tg("answerCallbackQuery", { callback_query_id: cb.id, text, show_alert: alert }).catch(() => {});
  const lg = LOGIN_CB_RE.exec(String(cb.data || ""));
  if (lg) return onLoginCallback(cb, lg[1], lg[2]);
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
      const pending = await beginLoginConfirm(payload, msg.from);
      if (!pending) {
        await trySend(chatId, "⌛ Link đăng nhập đã hết hạn hoặc đã dùng. Mở lại trang /pricing và bấm “Đăng nhập bằng Telegram” để tạo link mới.");
        return;
      }
      const { text: body, reply_markup: markup } = loginConfirmMessage(pending);
      await trySend(chatId, body, { reply_markup: markup });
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
