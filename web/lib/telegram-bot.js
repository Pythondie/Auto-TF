// Xu ly update Telegram nhan qua webhook (/api/telegram/webhook). CHI chay phia server.
//   - callback_query "reg_<a|r>_<id>"                : admin duyet / tu choi / thu hoi dang ky tai khoan
//   - "/start <token>"                               : yeu cau dang nhap tu trang /tai-khoan (deep link) -> hoi KHOP MA SO
//   - callback_query "lg_<ma|x|ok>_<ref>"             : nguoi dung chon ma so dang hien tren trinh duyet / tu choi
//   - "/start", "/taikhoan"                          : huong dan / xem trang thai duyet tai khoan
//   - "/hotro <noi dung>"                            : gui yeu cau ho tro / quyen du lieu ca nhan toi admin
//   - callback_query "approve_/reject_<id>" (nut nap VIP cu con trong chat admin) -> bao da ngung
//   - "/start nhantin", "/nhantin" + callback_query "sb_<token>" : dang ky ban tin sang (double opt-in, lib/newsletter)
//   - "/huy", "/homnay"                              : ngung nhan ban tin / xem ban tin hom nay
//   - my_chat_member "kicked" (nguoi dung chan bot)  : ngung gui ban tin
//   - "/canhbao", "/xoa", "/pro", "/start canhbao|pro" + callback_query "po_*" : canh bao gia tra phi (lib/alerts)
//   - (admin) "/cap <telegram_id> <so ngay>", "/doanhthu"  : tang ngay Pro / xem doanh thu
//   - (admin) "/thongke [so ngay]"                  : bao cao do luong (lib/metrics) - luot vao, tien ich, CTA, nguon
import "server-only";
import { beginLoginConfirm, decideRegistration, finishLoginConfirm, getUserByTelegram } from "./members";
import { SUB_CALLBACK_RE, confirmCallback, markBlocked, subscribeReply, todayReply, unsubscribeReply } from "./newsletter/bot";
import { REG_CALLBACK_RE, accountUrl, memberDecisionText, registrationKeyboard, registrationText } from "./registrations";
import { adminTelegramId, html, tg } from "./telegram";
import { ORDER_CB_RE, alertCommand, deleteCommand, grantCommand, orderCallback, proCommand, revenueCommand, sendTo } from "./alerts/server";
import { throttle } from "./throttle";
import { statsReply } from "./metrics-server";

const LEGACY_PAYMENT_RE = /^(approve|reject)_[A-Z2-9]{8}$/;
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

const LOGIN_RESULT = {
  ok: ["✅ <b>Đã xác nhận đăng nhập.</b> Quay lại trình duyệt – trang tự đăng nhập trong vài giây.", "Đã xác nhận đăng nhập"],
  mismatch: ["⛔ <b>Sai mã số – link đăng nhập đã bị huỷ.</b>\nNếu ai đó gửi link này cho bạn, đó là lừa đảo chiếm tài khoản. Nếu đúng là bạn, tạo link mới trên trang /tai-khoan.", "Sai mã – đã huỷ link"],
  denied: ["🛡️ <b>Đã huỷ yêu cầu đăng nhập.</b> Không ai vào được tài khoản của bạn bằng link này.", "Đã huỷ yêu cầu"],
  expired: ["⌛ Link đăng nhập đã hết hạn / đã dùng. Mở lại trang /tai-khoan để tạo link mới.", "Link đã hết hạn"],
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
    "🔐 <b>Yêu cầu đăng nhập Website của Trọng Đại</b>",
    "",
    `Thiết bị: <b>${html(info?.device || "không rõ")}</b>`,
    `IP: <code>${html(info?.ip || "không rõ")}</code>${at ? ` · lúc ${html(at)}` : ""}`,
    "",
    legacy ? "Bấm <b>Xác nhận</b> nếu chính bạn vừa bấm “Đăng nhập bằng Telegram” trên trình duyệt." : "Chọn đúng <b>mã số đang hiện trên trình duyệt của bạn</b>:",
    "",
    "⚠️ Chỉ chọn số bạn <b>tự nhìn thấy trên trình duyệt của mình</b>. Ai đó gửi link này cho bạn / bảo bạn chọn số nào (nhận quà, nhờ bấm hộ…)? Đó là lừa đảo chiếm tài khoản – bấm “Không phải tôi”.",
  ].join("\n");
  const first = legacy ? [{ text: "✅ Xác nhận", callback_data: `lg_ok_${ref}` }] : choices.map((c) => ({ text: c, callback_data: `lg_${c}_${ref}` }));
  return { text, reply_markup: { inline_keyboard: [first, [{ text: "❌ Không phải tôi", callback_data: `lg_x_${ref}` }]] } };
}

async function onCallback(cb) {
  const answer = (text, alert = false) => tg("answerCallbackQuery", { callback_query_id: cb.id, text, show_alert: alert }).catch(() => {});
  const data = String(cb.data || "");
  const lg = LOGIN_CB_RE.exec(data);
  if (lg) return onLoginCallback(cb, lg[1], lg[2]);
  const sb = SUB_CALLBACK_RE.exec(data);
  if (sb) return onSubscribeCallback(cb, sb[1], answer);
  if (ORDER_CB_RE.test(data)) return onOrderCallback(cb, data, answer);
  const isAdmin = Boolean(adminTelegramId()) && String(cb.from?.id) === adminTelegramId();
  if (LEGACY_PAYMENT_RE.test(data)) {
    if (cb.message?.chat?.id && cb.message?.message_id) {
      await tg("editMessageReplyMarkup", { chat_id: cb.message.chat.id, message_id: cb.message.message_id, reply_markup: { inline_keyboard: [] } }).catch(() => {});
    }
    return answer("Nạp VIP đã ngừng – website chuyển sang nhận quyên góp.", true);
  }
  const m = REG_CALLBACK_RE.exec(data);
  if (!m) return answer("Nút không hợp lệ.");
  // CHI admin duoc duyet (ke ca khi tin nhan bi chuyen tiep cho nguoi khac)
  if (!isAdmin) return answer("Bạn không có quyền duyệt tài khoản.", true);

  const [, action, id] = m;
  let result;
  try {
    result = await decideRegistration(id, action === "a", `tg:${cb.from.id}`);
  } catch (err) {
    console.error(`[telegram] registration ${id}: ${err?.message || err}`);
    return answer("Lỗi cơ sở dữ liệu – bấm lại sau ít giây.", true);
  }
  if (!result) return answer("Không tìm thấy tài khoản này.", true);
  const { user, changed } = result;

  // Cap nhat tin nhan goc: dong trang thai moi + nut dao nguoc quyet dinh
  if (cb.message?.chat?.id && cb.message?.message_id) {
    await tg("editMessageText", {
      chat_id: cb.message.chat.id, message_id: cb.message.message_id, text: registrationText(user),
      parse_mode: "HTML", disable_web_page_preview: true, reply_markup: registrationKeyboard(user),
    }).catch(() => {});
  }
  if (!changed) return answer("Tài khoản đã ở trạng thái này từ trước.");
  if (user.telegram_id) await trySend(user.telegram_id, memberDecisionText(user));
  return answer(user.status === "approved" ? "Đã duyệt tài khoản." : "Đã từ chối / thu hồi.");
}

/** Nut don Pro (po_*): chon goi -> gui ma VietQR; "da chuyen" -> bao admin; admin xac nhan / tu choi. */
async function onOrderCallback(cb, data, answer) {
  if (!throttle(`po:${cb.from?.id}`, 10, 60_000).ok) return answer("Bấm chậm lại một chút.");
  let out;
  try {
    out = await orderCallback(data, cb.from?.id);
  } catch (err) {
    console.error(`[telegram] order ${data}: ${err?.message || err}`);
    return answer("Lỗi máy chủ – bấm lại sau ít giây.", true);
  }
  if (out.edit && cb.message?.chat?.id && cb.message?.message_id) {
    await tg("editMessageText", {
      chat_id: cb.message.chat.id, message_id: cb.message.message_id, text: out.edit, parse_mode: "HTML",
      disable_web_page_preview: true, reply_markup: { inline_keyboard: [] },
    }).catch(() => {});
  }
  if (out.reply && cb.message?.chat?.id) await sendTo(String(cb.message.chat.id), out.reply);
  return answer(out.answer, Boolean(out.alert));
}

/** Lenh canh bao gia: loi DB / nguon -> bao ngan gon. */
async function replyAlerts(chatId, make) {
  if (!throttle(`alerts:${chatId}`, 20, 600_000).ok) return trySend(chatId, "Bạn thao tác hơi nhanh – thử lại sau ít phút.");
  try {
    const r = await make();
    await sendTo(String(chatId), r);
  } catch (err) {
    console.error(`[telegram] alerts: ${err?.message || err}`);
    await trySend(chatId, "⚠️ Cảnh báo giá tạm thời chưa sẵn sàng, vui lòng thử lại sau.");
  }
}

const SUB_RESULT = {
  ok: ["✅ <b>Đã xác nhận.</b> Bạn sẽ nhận bản tin lúc 07:30 mỗi sáng (tối đa 1 tin/ngày). Xem ngay: /homnay · Ngừng nhận: /huy", "Đã đăng ký bản tin"],
  invalid: ["⌛ Nút xác nhận đã hết hạn hoặc đã huỷ. Gõ /nhantin để đăng ký lại.", "Nút đã hết hạn"],
};

/** Nut "Xac nhan nhan tin" (buoc 2 double opt-in). Chi chinh chu chat bam moi co hieu luc. */
async function onSubscribeCallback(cb, token, answer) {
  let result;
  try {
    result = await confirmCallback(token, cb.from?.id);
  } catch (err) {
    console.error(`[telegram] newsletter confirm: ${err?.message || err}`);
    result = "unavailable";
  }
  if (result === "unavailable") return answer("Lỗi cơ sở dữ liệu – bấm lại sau ít giây.", true);
  if (result === "not-yours") return answer("Nút này dành cho người đã yêu cầu đăng ký. Gõ /nhantin để tự đăng ký.", true);
  const [text, short] = SUB_RESULT[result];
  if (cb.message?.chat?.id && cb.message?.message_id) {
    await tg("editMessageText", {
      chat_id: cb.message.chat.id, message_id: cb.message.message_id, text, parse_mode: "HTML",
      disable_web_page_preview: true, reply_markup: { inline_keyboard: [] },
    }).catch(() => {});
  }
  return answer(short);
}

/** Lenh ban tin: loi DB / nguon -> bao ngan gon, khong lo loi tho. */
async function replyNewsletter(chatId, make) {
  try {
    const r = await make();
    await trySend(chatId, r.text, r.reply_markup ? { reply_markup: r.reply_markup } : undefined);
  } catch (err) {
    console.error(`[telegram] newsletter: ${err?.message || err}`);
    await trySend(chatId, "⚠️ Bản tin tạm thời chưa sẵn sàng, vui lòng thử lại sau.");
  }
}

const STATUS_REPLY = {
  approved: "✅ Tài khoản đã được duyệt – dữ liệu được lưu lên Cloud.",
  pending: "⏳ Tài khoản đang chờ admin duyệt.",
  rejected: "ℹ️ Tài khoản chưa được duyệt – dữ liệu chỉ lưu trên trình duyệt.",
};

async function onMessage(msg) {
  if (msg.chat?.type !== "private" || !msg.from || msg.from.is_bot) return;
  const text = String(msg.text || "").trim();
  const chatId = msg.chat.id;

  if (text.startsWith("/start")) {
    const payload = text.split(/\s+/)[1] || "";
    if (payload === "nhantin") return replyNewsletter(chatId, () => subscribeReply(chatId));
    if (payload === "canhbao") return replyAlerts(chatId, () => alertCommand(chatId, ""));
    if (payload === "pro") return replyAlerts(chatId, () => proCommand(chatId));
    if (payload) {
      const pending = await beginLoginConfirm(payload, msg.from);
      if (!pending) {
        await trySend(chatId, "⌛ Link đăng nhập đã hết hạn hoặc đã dùng. Mở lại trang /tai-khoan và bấm “Đăng ký / đăng nhập bằng Telegram” để tạo link mới.");
        return;
      }
      const { text: body, reply_markup: markup } = loginConfirmMessage(pending);
      await trySend(chatId, body, { reply_markup: markup });
      return;
    }
    await trySend(chatId, [
      "👋 <b>Bot của Trọng Đại</b>",
      "",
      `Đăng ký tài khoản để lưu dữ liệu: mở ${html(accountUrl())} → “Đăng ký / đăng nhập bằng Telegram”, rồi chờ admin duyệt.`,
      "Lệnh: /taikhoan – xem trạng thái tài khoản.",
      "Bản tin sáng (giá vàng, USD, lãi suất – tối đa 1 tin/ngày): /nhantin · xem ngay: /homnay · ngừng: /huy",
      "🔔 Cảnh báo khi giá vàng / ngoại tệ chạm mức bạn đặt: /canhbao · gói Pro: /pro",
      "Hỗ trợ / yêu cầu xem, sửa, xoá dữ liệu: /hotro &lt;nội dung&gt;",
    ].join("\n"));
    return;
  }

  if (/^\/nhantin\b/i.test(text)) return replyNewsletter(chatId, () => subscribeReply(chatId));
  if (/^\/(huy|stop)\b/i.test(text)) return replyNewsletter(chatId, () => unsubscribeReply(chatId));
  if (/^\/homnay\b/i.test(text)) {
    // Tin theo yeu cau (khong tinh vao luot gui tu dong): 5 lan / 10 phut / nguoi de khong bi lam dung
    if (!throttle(`homnay:${chatId}`, 5, 600_000).ok) return trySend(chatId, "Bạn vừa xem bản tin – thử lại sau ít phút.");
    return replyNewsletter(chatId, () => todayReply(chatId));
  }

  if (/^\/(hotro|support)\b/i.test(text)) return onSupport(msg, text.replace(/^\/\S+\s*/, ""));

  const argsOf = () => text.replace(/^\/\S+\s*/, "").slice(0, 200);
  if (/^\/(canhbao|alert)(@\w+)?\b/i.test(text)) return replyAlerts(chatId, () => alertCommand(chatId, argsOf()));
  if (/^\/xoa(@\w+)?\b/i.test(text)) return replyAlerts(chatId, () => deleteCommand(chatId, argsOf()));
  if (/^\/(pro|goi)(@\w+)?\b/i.test(text)) return replyAlerts(chatId, () => proCommand(chatId));
  const isAdmin = Boolean(adminTelegramId()) && String(msg.from.id) === adminTelegramId();
  if (isAdmin && /^\/cap\b/i.test(text)) return replyAlerts(chatId, () => grantCommand(argsOf()));
  if (isAdmin && /^\/doanhthu\b/i.test(text)) return replyAlerts(chatId, () => revenueCommand());
  if (isAdmin && /^\/thongke\b/i.test(text)) return replyAlerts(chatId, () => statsReply(Number(argsOf().split(/\s+/)[0]) || 7));

  if (/^\/(taikhoan|vip)\b/i.test(text)) {
    const user = await getUserByTelegram(msg.from.id);
    await trySend(chatId, !user
      ? `Bạn chưa có tài khoản. Đăng ký tại ${html(accountUrl())}.`
      : `${STATUS_REPLY[user.status] || STATUS_REPLY.pending} (User ID <code>${html(user.id)}</code>)`);
    return;
  }
}

/**
 * /hotro <noi dung>: chuyen nguyen van (da escape, cat 1500 ky tu) toi admin kem Telegram ID + username de tra loi.
 * Chong spam: 3 lan / 10 phut / tai khoan Telegram (bo nho instance).
 */
async function onSupport(msg, body) {
  const chatId = msg.chat.id;
  const content = String(body || "").trim().slice(0, 1500);
  if (content.length < 5) {
    await trySend(chatId, "✍️ Gõ <b>/hotro</b> kèm nội dung, ví dụ:\n<code>/hotro Tôi muốn xoá tài khoản và dữ liệu của mình</code>");
    return;
  }
  const limit = throttle(`tg-support:${msg.from.id}`, 3, 10 * 60_000);
  if (!limit.ok) {
    await trySend(chatId, `⏳ Bạn vừa gửi nhiều yêu cầu – đợi khoảng ${Math.ceil(limit.retryAfter / 60)} phút rồi gửi tiếp.`);
    return;
  }
  const admin = adminTelegramId();
  if (!admin) {
    await trySend(chatId, "⚠️ Kênh hỗ trợ tạm thời chưa sẵn sàng – thử lại sau.");
    return;
  }
  const who = msg.from.username ? `@${msg.from.username}` : String(msg.from.first_name || "").slice(0, 60) || "(không tên)";
  try {
    await send(admin, [
      "🆘 <b>Yêu cầu hỗ trợ</b>",
      `Từ: ${html(who)} · Telegram ID <code>${html(String(msg.from.id))}</code>`,
      "",
      html(content),
      "",
      `Trả lời: mở chat với ${msg.from.username ? html(who) : "người dùng qua Telegram ID ở trên"}.`,
    ].join("\n"));
  } catch {
    await trySend(chatId, "⚠️ Chưa gửi được yêu cầu – thử lại sau ít phút.");
    return;
  }
  await trySend(chatId, "✅ Đã chuyển yêu cầu tới admin. Bạn sẽ nhận phản hồi qua Telegram, thường trong vòng 72 giờ.");
}

/** Xu ly 1 update (loi duoc ghi log; webhook van tra 200 de Telegram khong gui lai lien tuc). */
export async function handleUpdate(update) {
  if (update?.callback_query) return onCallback(update.callback_query);
  if (update?.message) return onMessage(update.message);
  // Nguoi dung chan bot (chat rieng) -> ngung gui ban tin
  const mcm = update?.my_chat_member;
  if (mcm?.chat?.type === "private" && mcm.new_chat_member?.status === "kicked") {
    return markBlocked(mcm.chat.id).catch((err) => console.error(`[telegram] newsletter block: ${err?.message || err}`));
  }
  return undefined;
}
