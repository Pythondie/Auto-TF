// Lenh ban tin cho bot Telegram (spec v5 Phase 4.1) - goi tu lib/telegram-bot.js:
//   /start nhantin, /nhantin -> ban ghi 'pending' + tin xac nhan co nut "sb_<token>" (buoc 1 double opt-in)
//   nut sb_<token>          -> 'active' (buoc 2) - chi chinh chu chat do bam moi co hieu luc
//   /huy                    -> 'unsubscribed'
//   /homnay                 -> gui lai ban tin hom nay theo yeu cau (khong tinh vao luot gui tu dong)
//   chan bot (my_chat_member kicked) -> 'unsubscribed'
import "server-only";
import { loadDigest, pushDb, unsubUrl } from "./server";
import { telegramText } from "./digest";
import { confirmSubscription, findByTarget, findByToken, normalizeChatId, requestSubscription, unsubscribe } from "./subscriber";

export const SUB_CALLBACK_RE = /^sb_([A-Za-z0-9_-]{43})$/;

export interface BotReply {
  text: string;
  reply_markup?: { inline_keyboard: { text: string; callback_data: string }[][] };
}

const UNAVAILABLE: BotReply = { text: "⚠️ Bản tin tạm thời chưa sẵn sàng, vui lòng thử lại sau." };

/** Buoc 1: tao / lam moi ban ghi 'pending' va tra ve tin xac nhan kem nut. */
export async function subscribeReply(chatIdRaw: unknown): Promise<BotReply> {
  const chatId = normalizeChatId(chatIdRaw);
  const exec = pushDb();
  if (!chatId || !exec) return UNAVAILABLE;
  const out = await requestSubscription(exec, "tg", chatId);
  if (out.kind === "already-active") return { text: "✅ Bạn đang nhận bản tin sáng (07:30 mỗi ngày). Gõ /homnay để xem bản hôm nay, /huy để ngừng nhận." };
  if (out.kind === "throttled") return { text: `ℹ️ Tin xác nhận vừa được gửi – kéo lên và bấm “Xác nhận nhận tin”. Có thể yêu cầu lại sau ${Math.ceil(out.retryAfterSec / 60)} phút.` };
  return {
    text: [
      "📰 <b>Bản tin sáng</b>",
      "Mỗi sáng 07:30, tối đa 1 tin/ngày: giá vàng SJC, USD/VND, lãi suất tiết kiệm cao nhất. Không quảng cáo.",
      "Bấm nút bên dưới để xác nhận. Ngừng nhận bất cứ lúc nào bằng /huy.",
    ].join("\n"),
    reply_markup: { inline_keyboard: [[{ text: "✅ Xác nhận nhận tin", callback_data: `sb_${out.token}` }]] },
  };
}

export type ConfirmResult = "ok" | "not-yours" | "invalid" | "unavailable";

/** Buoc 2: nut sb_<token>. Token phai thuoc chinh chat cua nguoi bam (tin bi chuyen tiep -> khong co hieu luc). */
export async function confirmCallback(token: string, fromId: unknown): Promise<ConfirmResult> {
  const exec = pushDb();
  if (!exec) return "unavailable";
  const sub = await findByToken(exec, token);
  if (!sub || sub.channel !== "tg" || sub.status === "unsubscribed") return "invalid";
  if (sub.externalId !== normalizeChatId(fromId)) return "not-yours";
  return (await confirmSubscription(exec, token)) ? "ok" : "invalid";
}

export async function unsubscribeReply(chatIdRaw: unknown): Promise<BotReply> {
  const chatId = normalizeChatId(chatIdRaw);
  const exec = pushDb();
  if (!chatId || !exec) return UNAVAILABLE;
  const sub = await unsubscribe(exec, { channel: "tg", externalId: chatId });
  return { text: sub ? "🛑 Đã huỷ – bạn sẽ không nhận bản tin sáng nữa. Muốn nhận lại: /nhantin" : "Bạn chưa đăng ký bản tin. Muốn nhận: /nhantin" };
}

/** Nguoi dung chan bot -> ngung gui (khong gui tin nao vi bot da bi chan). */
export async function markBlocked(chatIdRaw: unknown): Promise<void> {
  const chatId = normalizeChatId(chatIdRaw);
  const exec = pushDb();
  if (chatId && exec) await unsubscribe(exec, { channel: "tg", externalId: chatId });
}

export async function todayReply(chatIdRaw: unknown): Promise<BotReply> {
  const digest = await loadDigest();
  if (!digest) return { text: "⚠️ Chưa có số liệu hôm nay – các nguồn đang cập nhật, thử lại sau ít phút." };
  const chatId = normalizeChatId(chatIdRaw);
  const exec = pushDb();
  const sub = chatId && exec ? await findByTarget(exec, "tg", chatId) : null;
  const active = sub?.status === "active";
  const text = telegramText(digest, active ? unsubUrl(sub.token) : null, active);
  return { text: active ? text : `${text}\n\n📬 Nhận tự động mỗi sáng: /nhantin` };
}
