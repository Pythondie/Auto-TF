// Canh bao gia tra phi (Task 47) - phan SERVER: du lieu cache, Telegram, cron, thanh toan (VietQR tai khoan quyen gop BIDV).
import "server-only";
import { getData } from "@/lib/data/cache";
import { snapshotDb } from "@/lib/data/snapshot-db";
import type { FxItem, GoldItem } from "@/lib/data/types";
import { donationConfig } from "@/lib/donation";
import { SITE_URL } from "@/lib/seo";
import { adminTelegramId, botUsername, html, tg, TelegramError } from "@/lib/telegram";
import {
  activeAlerts, addAlert, claimFire, claimNotify, createOrder, currentValue, DAY_MS, deleteAlert, extendPlan, fmtValue, fmtVnd,
  FREE_LIMIT, fulfillOrder, getOrder, instrumentOf, isPro, listAlerts, memoOf, ORDER_TTL_MS, parseAlert, planUntil, plans,
  processExpiry, PRO_LIMIT, rejectOrder, revenueStats, shouldFire, type Alert, type Order,
} from "./core";

export const alertsDb = snapshotDb;

type Markup = { inline_keyboard: { text: string; callback_data?: string; url?: string }[][] };
export interface Reply {
  text: string;
  reply_markup?: Markup;
  photo?: string; // co anh -> gui sendPhoto (caption = text)
}

const site = () => SITE_URL.replace(/\/+$/, "");
const vnDate = (ms: number) => new Date(ms).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
const UNAVAILABLE: Reply = { text: "⚠️ Cảnh báo giá tạm thời chưa sẵn sàng, vui lòng thử lại sau." };

export async function alertsLink(payload: "canhbao" | "pro" = "canhbao"): Promise<string | null> {
  try {
    const u = await botUsername();
    return u ? `https://t.me/${u}?start=${payload}` : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- du lieu
export interface Market {
  gold: GoldItem[];
  fx: FxItem[];
  fxCodes: string[];
  stale: boolean;
}
export async function loadMarket(): Promise<Market> {
  const [g, f] = await Promise.all([getData("gold").catch(() => null), getData("fx").catch(() => null)]);
  const fx = (f?.data ?? []) as FxItem[];
  return { gold: (g?.data ?? []) as GoldItem[], fx, fxCodes: fx.filter((x) => x.sell || x.mid).map((x) => x.code), stale: Boolean(g?.stale || f?.stale) };
}

const insOf = (key: string, m: Market) => instrumentOf(key, m.fxCodes) ?? { key, label: key.toUpperCase(), unit: "VND" as const };

function describe(a: Alert, m: Market): string {
  const ins = insOf(a.instrument, m);
  if (a.kind === "move") return `${ins.label} biến động ±${String(a.target).replace(".", ",")}% (mốc ${a.base ? fmtValue(ins.unit, a.base) : "?"})`;
  return `${ins.label} ${a.kind === "above" ? "≥" : "≤"} ${fmtValue(ins.unit, a.target)}`;
}

// ---------------------------------------------------------------- lenh bot
const HELP = [
  "🔔 <b>Cảnh báo giá</b> – bot nhắn ngay khi giá chạm mức bạn đặt (kiểm tra mỗi 10 phút).",
  "",
  "<b>Đặt:</b>",
  "<code>/canhbao sjc tren 140</code> – vàng miếng SJC bán ≥ 140 triệu/lượng",
  "<code>/canhbao nhan duoi 130,5</code> – nhẫn trơn 999.9 bán ≤ 130,5 triệu",
  "<code>/canhbao usd duoi 25.900</code> – USD Vietcombank bán ≤ 25.900đ",
  "<code>/canhbao xau &gt; 4000</code> – vàng thế giới ≥ 4.000 USD/oz",
  "<code>/canhbao sjc 1%</code> – báo mỗi khi giá lệch ≥ 1% (Pro)",
  "",
  "<b>Quản lý:</b> /canhbao (xem danh sách) · <code>/xoa 12</code> (xoá cảnh báo số 12) · /pro (nâng cấp)",
].join("\n");

async function statusBlock(chatId: string, exec: NonNullable<ReturnType<typeof alertsDb>>, now: number, m: Market): Promise<string> {
  const until = await planUntil(exec, chatId);
  const pro = isPro(until, now);
  const list = await listAlerts(exec, chatId);
  const head = pro ? `⭐ <b>Pro</b> đến ${vnDate(until)} · tối đa ${PRO_LIMIT} cảnh báo` : `Gói miễn phí · ${FREE_LIMIT} cảnh báo “trên/dưới” · /pro để mở ${PRO_LIMIT} cảnh báo + biến động %`;
  const lines = list.length
    ? list.map((a) => `#${a.id} ${a.status === "paused" ? "⏸ " : ""}${html(describe(a, m))}`)
    : ["Chưa có cảnh báo nào."];
  return [head, "", ...lines].join("\n");
}

/** /canhbao [tham so]. Khong tham so -> huong dan + danh sach. */
export async function alertCommand(chatIdRaw: unknown, args: string, now: number = Date.now()): Promise<Reply> {
  const chatId = String(chatIdRaw);
  const exec = alertsDb();
  if (!exec) return UNAVAILABLE;
  const m = await loadMarket();
  if (!args.trim()) return { text: `${HELP}\n\n${await statusBlock(chatId, exec, now, m)}` };
  const p = parseAlert(args, m.fxCodes);
  if (!p.ok) return { text: `⚠️ ${html(p.error)}\n\n${HELP}` };
  const value = currentValue(p.instrument.key, m.gold, m.fx);
  if (p.kind === "move" && value === null) return { text: "⚠️ Chưa có giá hiện tại của mã này để làm mốc – thử lại sau ít phút." };
  const r = await addAlert(exec, chatId, { instrument: p.instrument.key, kind: p.kind, target: p.target }, value, now);
  if (!r.ok) {
    return r.reason === "pro-only"
      ? { text: "⭐ Cảnh báo biến động % chỉ có ở gói <b>Pro</b>.", reply_markup: proButton() }
      : { text: `⚠️ Đã đủ ${r.limit} cảnh báo của gói hiện tại. Xoá bớt bằng <code>/xoa &lt;số&gt;</code>${r.limit === FREE_LIMIT ? ` hoặc nâng cấp Pro (${PRO_LIMIT} cảnh báo).` : "."}`, reply_markup: r.limit === FREE_LIMIT ? proButton() : undefined };
  }
  const now_ = value !== null ? `\nGiá hiện tại: ${fmtValue(p.instrument.unit, value)}${m.stale ? " (nguồn đang dùng bản dự phòng)" : ""}` : "";
  const already = value !== null && p.kind !== "move" && shouldFire(p.kind, p.target, null, value) ? "\nℹ️ Giá hiện tại đã thoả điều kiện – bạn sẽ nhận tin ở lượt kiểm tra tới." : "";
  return { text: `✅ Đã đặt cảnh báo #${r.alert.id}: ${html(describe(r.alert, m))}${now_}${already}\nXoá: <code>/xoa ${r.alert.id}</code>` };
}

export async function deleteCommand(chatIdRaw: unknown, args: string): Promise<Reply> {
  const exec = alertsDb();
  if (!exec) return UNAVAILABLE;
  const id = Number(String(args).trim().replace(/^#/, ""));
  if (!Number.isSafeInteger(id) || id <= 0) return { text: "Gõ <code>/xoa &lt;số&gt;</code>, số lấy từ danh sách /canhbao." };
  return { text: (await deleteAlert(exec, String(chatIdRaw), id)) ? `🗑 Đã xoá cảnh báo #${id}.` : `Không tìm thấy cảnh báo #${id} của bạn.` };
}

const proButton = (): Markup => ({ inline_keyboard: [[{ text: "⭐ Xem gói Pro", callback_data: "po_menu" }]] });

/** /pro: gioi thieu + nut chon goi. */
export async function proCommand(chatIdRaw: unknown, now: number = Date.now()): Promise<Reply> {
  const exec = alertsDb();
  const until = exec ? await planUntil(exec, String(chatIdRaw)).catch(() => 0) : 0;
  const ps = plans();
  if (!donationConfig().configured) return { text: "⭐ Gói Pro sắp mở – hiện tất cả mọi người dùng gói miễn phí." };
  return {
    text: [
      "⭐ <b>Cảnh báo giá Pro</b>",
      `• Tối đa ${PRO_LIMIT} cảnh báo cùng lúc (miễn phí: ${FREE_LIMIT})`,
      "• Cảnh báo biến động % – báo mỗi lần giá lệch mạnh, tự đặt lại mốc",
      "• Vàng SJC, nhẫn 999.9, vàng thế giới và 20 ngoại tệ Vietcombank",
      "",
      ...ps.map((p) => `${p.label}: <b>${fmtVnd(p.amount)}</b>`),
      isPro(until, now) ? `\nBạn đang là Pro đến ${vnDate(until)} – mua thêm sẽ cộng dồn.` : "",
      "Thanh toán bằng chuyển khoản / quét VietQR, kích hoạt ngay khi tiền vào.",
    ].filter(Boolean).join("\n"),
    reply_markup: { inline_keyboard: [ps.map((p) => ({ text: `${p.label} – ${fmtVnd(p.amount)}`, callback_data: `po_buy_${p.id}` }))] },
  };
}

/** Anh VietQR (img.vietqr.io Quick Link) co san so tien + noi dung "ATF <ma don>". */
export function vietqrUrl(o: Order): string | null {
  const b = donationConfig();
  if (!b.configured) return null;
  const u = new URL(`https://img.vietqr.io/image/${encodeURIComponent(b.bankId)}-${encodeURIComponent(b.accountNo)}-compact2.png`);
  u.searchParams.set("amount", String(o.amount));
  u.searchParams.set("addInfo", memoOf(o.id));
  u.searchParams.set("accountName", b.accountName);
  return u.toString();
}

function orderReply(o: Order): Reply {
  const b = donationConfig();
  const label = plans().find((p) => p.id === o.plan)?.label ?? o.plan;
  return {
    photo: vietqrUrl(o) ?? undefined,
    text: [
      `🧾 <b>Đơn ${o.id}</b> · ${html(label)} · <b>${fmtVnd(o.amount)}</b>`,
      "",
      `Ngân hàng: <b>${html(b.bankName)}</b>`,
      `Số tài khoản: <code>${html(b.accountNo)}</code>`,
      `Chủ tài khoản: <b>${html(b.accountName)}</b>`,
      `Số tiền: <code>${o.amount}</code>`,
      `Nội dung: <code>${memoOf(o.id)}</code> (bắt buộc, để hệ thống nhận ra đơn)`,
      "",
      `Quét mã QR là đủ – số tiền và nội dung đã điền sẵn. Đơn giữ ${Math.round(ORDER_TTL_MS / DAY_MS)} ngày.`,
      "Chuyển xong bấm nút bên dưới để được kích hoạt nhanh hơn.",
    ].join("\n"),
    reply_markup: { inline_keyboard: [[{ text: "✅ Tôi đã chuyển khoản", callback_data: `po_paid_${o.id}` }]] },
  };
}

export const ORDER_CB_RE = /^po_(menu|buy_(m1|y1)|paid_([A-Z2-9]{8})|ok_([A-Z2-9]{8})|no_([A-Z2-9]{8}))$/;

export interface CallbackOut {
  answer: string;
  alert?: boolean;
  reply?: Reply; // tin moi gui vao chat nguoi bam
  edit?: string; // sua tin goc (bo nut)
}

/** Nut don hang. fromId = nguoi bam; admin moi duoc bam po_ok / po_no. */
export async function orderCallback(data: string, fromIdRaw: unknown, now: number = Date.now()): Promise<CallbackOut> {
  const m = ORDER_CB_RE.exec(data);
  const fromId = String(fromIdRaw ?? "");
  const exec = alertsDb();
  if (!m) return { answer: "Nút không hợp lệ." };
  if (!exec) return { answer: "Lỗi cơ sở dữ liệu – thử lại sau.", alert: true };
  if (m[1] === "menu") return { answer: "Gói Pro", reply: await proCommand(fromId, now) };
  if (m[2]) {
    if (!donationConfig().configured) return { answer: "Gói Pro chưa mở.", alert: true };
    const plan = plans().find((p) => p.id === m[2]);
    if (!plan) return { answer: "Gói không tồn tại." };
    const o = await createOrder(exec, fromId, plan, now);
    return { answer: `Đơn ${o.id}`, reply: orderReply(o) };
  }
  if (m[3]) {
    const o = await getOrder(exec, m[3]);
    if (!o || o.chatId !== fromId) return { answer: "Đơn không thuộc về bạn.", alert: true };
    if (o.status === "paid") return { answer: "Đơn đã được kích hoạt.", alert: true };
    if (!(await claimNotify(exec, o.id, now))) return { answer: "Đã báo admin – vui lòng chờ, thường dưới 12 giờ.", alert: true };
    await notifyAdmin(
      [`💰 <b>Đơn ${o.id}</b> báo đã chuyển khoản`, `Gói ${o.plan} · ${fmtVnd(o.amount)} · Telegram ID <code>${html(o.chatId)}</code>`, `Kiểm tra sao kê BIDV, nội dung <code>${memoOf(o.id)}</code>.`].join("\n"),
      { inline_keyboard: [[{ text: "✅ Đã nhận tiền", callback_data: `po_ok_${o.id}` }, { text: "❌ Chưa thấy", callback_data: `po_no_${o.id}` }]] },
    );
    return { answer: "Đã báo admin xác nhận.", reply: { text: `⏳ Đã ghi nhận đơn <b>${o.id}</b>. Gói sẽ được kích hoạt ngay khi xác nhận tiền vào (thường dưới 12 giờ). Bot sẽ nhắn bạn.` } };
  }
  const isAdmin = Boolean(adminTelegramId()) && fromId === adminTelegramId();
  if (!isAdmin) return { answer: "Bạn không có quyền xác nhận đơn.", alert: true };
  if (m[4]) {
    const r = await fulfillOrder(exec, m[4], `admin:${fromId}`, now);
    if (!r.ok) return { answer: { "not-found": "Không có đơn này.", already: "Đơn đã kích hoạt trước đó.", cancelled: "Đơn đã huỷ.", underpaid: "Thiếu tiền.", expired: "Đơn quá 30 ngày." }[r.reason], alert: true, edit: r.reason === "already" ? `✅ Đơn ${m[4]} đã kích hoạt.` : undefined };
    await notifyPaid(r.order, r.planUntil);
    return { answer: "Đã kích hoạt Pro.", edit: `✅ <b>Đơn ${r.order.id}</b> – đã kích hoạt Pro đến ${vnDate(r.planUntil)} (${fmtVnd(r.order.amount)}).` };
  }
  const o = await rejectOrder(exec, m[5]);
  if (o) await sendTo(o.chatId, { text: `ℹ️ Chưa thấy tiền của đơn <b>${o.id}</b>. Kiểm tra lại số tiền <code>${o.amount}</code> và nội dung <code>${memoOf(o.id)}</code>, rồi bấm “Tôi đã chuyển khoản” lần nữa. Cần hỗ trợ: /hotro` });
  return { answer: "Đã báo người mua.", edit: `❌ Đơn ${m[5]} – chưa thấy tiền (đã báo người mua).` };
}

// ---------------------------------------------------------------- admin
export async function grantCommand(args: string, now: number = Date.now()): Promise<Reply> {
  const exec = alertsDb();
  if (!exec) return UNAVAILABLE;
  const [id, daysRaw] = String(args).trim().split(/\s+/);
  const days = Number(daysRaw);
  if (!/^\d{3,20}$/.test(id || "") || !Number.isInteger(days) || days < 1 || days > 3650) return { text: "Cú pháp: <code>/cap &lt;telegram_id&gt; &lt;số ngày&gt;</code>" };
  const until = await extendPlan(exec, id, days, now);
  await sendTo(id, { text: `🎁 Bạn được tặng <b>${days} ngày Pro</b> – hiệu lực đến ${vnDate(until)}. Gõ /canhbao để đặt cảnh báo.` });
  return { text: `✅ Đã cộng ${days} ngày Pro cho <code>${id}</code> (đến ${vnDate(until)}).` };
}

export async function revenueCommand(now: number = Date.now()): Promise<Reply> {
  const exec = alertsDb();
  if (!exec) return UNAVAILABLE;
  const s = await revenueStats(exec, now);
  return {
    text: [
      "📊 <b>Cảnh báo giá</b>",
      `Pro đang hiệu lực: <b>${s.pro}</b> người`,
      `Cảnh báo đang bật: ${s.alerts} (${s.users} người)`,
      `30 ngày: ${s.paid30} đơn · <b>${fmtVnd(s.amount30)}</b>`,
      `Tổng doanh thu: <b>${fmtVnd(s.amountAll)}</b> · đơn đang chờ: ${s.pending}`,
    ].join("\n"),
  };
}

// ---------------------------------------------------------------- gui tin
function gone(err: unknown): boolean {
  return err instanceof TelegramError && (err.status === 403 || (err.status === 400 && /chat not found|deactivated|blocked/i.test(err.description)));
}

export async function sendTo(chatId: string, r: Reply): Promise<"ok" | "gone" | "error"> {
  try {
    if (r.photo) {
      try {
        await tg("sendPhoto", { chat_id: chatId, photo: r.photo, caption: r.text, parse_mode: "HTML", reply_markup: r.reply_markup });
        return "ok";
      } catch (err) {
        if (gone(err)) return "gone"; // anh loi (vietqr cham) -> gui chu
      }
    }
    await tg("sendMessage", { chat_id: chatId, text: r.text, parse_mode: "HTML", disable_web_page_preview: true, reply_markup: r.reply_markup });
    return "ok";
  } catch (err) {
    return gone(err) ? "gone" : "error";
  }
}

async function notifyAdmin(text: string, reply_markup?: Markup) {
  const admin = adminTelegramId();
  if (admin) await sendTo(admin, { text, reply_markup });
}

async function notifyPaid(o: Order, until: number) {
  await sendTo(o.chatId, { text: `🎉 Đã nhận thanh toán đơn <b>${o.id}</b> – gói Pro hiệu lực đến <b>${vnDate(until)}</b>. Cảm ơn bạn!\nGõ /canhbao để đặt tối đa ${PRO_LIMIT} cảnh báo.` });
}

// ---------------------------------------------------------------- webhook thanh toan (tu dong)
/** Goi tu /api/payment/webhook khi co giao dich MOI mang ma don "ATF <ma>". */
export async function onPayment(orderId: string, amount: number, transactionId: string, now: number = Date.now()): Promise<string> {
  const exec = alertsDb();
  if (!exec) return "no-db";
  const r = await fulfillOrder(exec, orderId, `auto:${transactionId}`, now, amount);
  if (r.ok) {
    await notifyPaid(r.order, r.planUntil);
    await notifyAdmin(`💰 <b>+${fmtVnd(amount)}</b> – đơn ${r.order.id} (${r.order.plan}) tự kích hoạt Pro đến ${vnDate(r.planUntil)}.`);
    return "fulfilled";
  }
  if (r.reason === "underpaid" && r.order) {
    await notifyAdmin(`⚠️ Đơn ${r.order.id} nhận ${fmtVnd(amount)} – THIẾU so với ${fmtVnd(r.order.amount)}. Xử lý tay: <code>/cap ${r.order.chatId} &lt;số ngày&gt;</code>`);
  }
  return r.reason;
}

// ---------------------------------------------------------------- cron
export interface RunResult {
  checked: number;
  fired: number;
  failed: number;
  gone: number;
  reminded: number;
  expired: number;
  missing: string[];
}

/** 1 luot kiem tra (cron moi 10 phut): ban canh bao den nguong + nhac / xu ly het han goi. */
export async function runAlerts(now: number = Date.now()): Promise<RunResult | null> {
  const exec = alertsDb();
  if (!exec) return null;
  const m = await loadMarket();
  const out: RunResult = { checked: 0, fired: 0, failed: 0, gone: 0, reminded: 0, expired: 0, missing: [] };
  const goneChats = new Set<string>();
  for (const a of await activeAlerts(exec)) {
    out.checked += 1;
    if (goneChats.has(a.chatId)) continue;
    const v = currentValue(a.instrument, m.gold, m.fx);
    if (v === null) {
      if (!out.missing.includes(a.instrument)) out.missing.push(a.instrument);
      continue;
    }
    if (!shouldFire(a.kind, a.target, a.base, v)) continue;
    if (!(await claimFire(exec, a, v, now))) continue;
    const ins = insOf(a.instrument, m);
    const text = a.kind === "move"
      ? `🔔 <b>${html(ins.label)}</b> biến động ${v > (a.base ?? v) ? "▲ tăng" : "▼ giảm"} ${(Math.abs(v - (a.base ?? v)) / (a.base ?? v) * 100).toFixed(2).replace(".", ",")}%\nTừ ${fmtValue(ins.unit, a.base ?? v)} → <b>${fmtValue(ins.unit, v)}</b>\nMốc mới đã đặt lại. Xoá: <code>/xoa ${a.id}</code>`
      : `🔔 <b>${html(ins.label)}</b> đã ${a.kind === "above" ? "lên" : "xuống"} <b>${fmtValue(ins.unit, v)}</b> (ngưỡng ${a.kind === "above" ? "≥" : "≤"} ${fmtValue(ins.unit, a.target)})\nĐặt lại: /canhbao · Chi tiết: ${site()}/${ins.unit === "VND" ? "ty-gia" : "gia-vang"}`;
    const s = await sendTo(a.chatId, { text });
    if (s === "ok") out.fired += 1;
    else if (s === "gone") {
      out.gone += 1;
      goneChats.add(a.chatId);
      await deleteAlert(exec, a.chatId, a.id);
    } else out.failed += 1;
  }
  const exp = await processExpiry(exec, now);
  for (const r of exp.remind) {
    if ((await sendTo(r.chatId, { text: `⏰ Gói Pro của bạn hết hạn ngày <b>${vnDate(r.planUntil)}</b>. Gia hạn để giữ ${PRO_LIMIT} cảnh báo và cảnh báo biến động %.`, reply_markup: proButton() })) === "ok") out.reminded += 1;
  }
  for (const r of exp.expired) {
    out.expired += 1;
    await sendTo(r.chatId, { text: `ℹ️ Gói Pro đã hết hạn.${r.paused ? ` ${r.paused} cảnh báo được tạm dừng (giữ lại ${FREE_LIMIT} cảnh báo “trên/dưới” của gói miễn phí) và sẽ tự bật lại khi gia hạn.` : ""}`, reply_markup: proButton() });
  }
  return out;
}
