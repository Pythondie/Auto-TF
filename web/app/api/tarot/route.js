// POST /api/tarot { question?, spread, cards: [{ id, reversed }], humor? } -> AI luan giai trai bai Tarot (cong khai + CSRF).
// POST /api/tarot { kind: "iching", question?, lines: [6..9 x6], humor? } -> AI luan giai que Kinh Dich (luot rieng).
// POST /api/tarot { kind: "dream" | "match" | "day" | "write" | "chat", ... } -> Giai mong / Hop tuoi / Xem ngay / AI viet /
//      Chat AI (lib/reading-kind; chat: lich su do client gui, model Tokns chon trong danh sach cho phep).
// POST /api/tarot { kind: "report", reason, source?, note?, excerpt, channel? } -> bao cao noi dung AI (lib/ai-report).
// GET  /api/tarot[?kind=...] -> { quota } so luot AI con lai hom nay cua loai do (kind=chat: kem { models, ai }).
// Han ngach (lib/tarot-quota): moi loai dem RIENG - khach / thanh vien thuong 3 luot moi loai moi ngay (AI viet 10)
// (00:00 gio VN), thanh vien da duyet + admin khong gioi han.
// humor (mac dinh true): AI chen tu long / meme dang hot cua gioi tre (lib/trend-slang, lam moi nen 6 gio / lan).
// Moi lan goi ton 1 luot AI -> gioi han rieng theo IP (ngoai rate limit 60/phut cua middleware) + tran chung moi instance.
// Khong luu cau hoi / ket qua tren may chu.
import { NextResponse } from "next/server";
import { clientIp, cookieOptions, guardMutation, guardRead } from "@/lib/server";
import { accessOf } from "@/lib/members";
import { DEVICE_COOKIE, kindLimit, newDeviceId, quotaKeys, quotaKind, quotaStatus, reserve, unlimited, validDeviceId } from "@/lib/tarot-quota";
import { throttle } from "@/lib/throttle";
import { readTextLimited } from "@/lib/api-guard";
import { aiConfigured } from "@/lib/ai";
import { TarotInputError } from "@/lib/tarot-ai";
import { readingKind } from "@/lib/reading-kind";
import { getTrends, pickSlang } from "@/lib/trend-slang";
import { CHAT_MAX_BODY, CHAT_MODELS } from "@/lib/chat-ai";
import { toknsConfigured } from "@/lib/tokns";
import { parseReport, reportMessage } from "@/lib/ai-report";
import { adminTelegramId, botToken, html, tg } from "@/lib/telegram";

export const dynamic = "force-dynamic";
export const maxDuration = 40;

const NO_STORE = { "Cache-Control": "no-store" };
const json = (data, status = 200, headers = {}) => NextResponse.json(data, { status, headers: { ...NO_STORE, ...headers } });
// Tran tuyet doi (Chat AI co the kem anh / PDF da nen); tung loai co tran rieng (reader.maxBody - cac loai khac 4-32 KB).
// Middleware bo qua tran 32 KB chung cho route nay (BIG_BODY_ROUTES) -> route tu chan.
const MAX_BODY = CHAT_MAX_BODY + 64 * 1024;
const DEVICE_MAX_AGE = 400 * 86400;

/** Quyen + cac bo dem luot cua request. Cookie thiet bi moi (khach lan dau) -> tra kem de route dat vao response. */
async function quotaContext(request, kind) {
  let access;
  try {
    access = await accessOf(request);
  } catch {
    access = { role: "guest", approved: false, user: null }; // Turso loi khi doc quyen -> tinh nhu khach (an toan: co gioi han)
  }
  const current = request.cookies.get(DEVICE_COOKIE)?.value;
  const deviceId = validDeviceId(current) ? current : newDeviceId();
  return { access, keys: quotaKeys(access, { deviceId, ip: clientIp(request) }, kind), newDevice: deviceId !== current ? deviceId : null };
}

function withDevice(response, newDevice) {
  if (newDevice) response.cookies.set(DEVICE_COOKIE, newDevice, cookieOptions(DEVICE_MAX_AGE));
  return response;
}

/** Bao cao noi dung AI: kiem tra, chong spam theo IP, gui admin qua Telegram (loi Telegram -> van ghi log, tra ok). */
async function handleReport(request, body) {
  const report = parseReport(body);
  if (!report) return json({ error: "Báo cáo chưa hợp lệ – chọn lý do giúp mình nhé.", code: "bad_input" }, 400);
  const byIp = throttle(`report:${clientIp(request)}`, 5, 10 * 60_000);
  if (!byIp.ok) return json({ error: "Bạn vừa gửi nhiều báo cáo – thử lại sau ít phút.", code: "rate_limited" }, 429, { "Retry-After": String(byIp.retryAfter) });
  console.warn(`[ai-report] ${report.source} ${report.reason} ${report.channel}`);
  const chat = adminTelegramId();
  if (botToken() && chat) {
    try {
      await tg("sendMessage", { chat_id: chat, text: reportMessage(report, html), parse_mode: "HTML", disable_web_page_preview: true });
    } catch (err) {
      console.error(`[ai-report] telegram: ${err?.message || err}`);
    }
  }
  return json({ ok: true });
}

export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  const kind = quotaKind(request.nextUrl.searchParams.get("kind"));
  const { keys, newDevice } = await quotaContext(request, kind);
  let quota;
  try {
    quota = await quotaStatus(keys);
  } catch (err) {
    console.error(`[tarot] quota: ${err?.message || err}`);
    quota = { unlimited: false, limit: kindLimit(kind), remaining: null };
  }
  // Chat AI: danh sach model (chi ten cong khai) + AI co bat khong - khong lo bien / key
  const extra = kind === "chat" ? { models: toknsConfigured() ? CHAT_MODELS : CHAT_MODELS.slice(0, 1), ai: aiConfigured() } : {};
  return withDevice(json({ quota, ...extra }), newDevice);
}

export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;

  // Doc theo luong, dem byte that (chunked / khai sai Content-Length van bi cat) - middleware bo qua tran 32 KB cho route nay
  const text = await readTextLimited(request, MAX_BODY);
  if (text === "too_large") return json({ error: "Dữ liệu quá lớn", code: "too_large" }, 413);
  let body;
  try {
    if (text === "bad_body") throw new Error("bad_body");
    body = JSON.parse(text || "{}");
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("not_object");
  } catch {
    return json({ error: "JSON không hợp lệ", code: "bad_json" }, 400);
  }
  if (body.kind === "report") return handleReport(request, body);
  const reader = readingKind(body);
  const { kind } = reader;
  if (JSON.stringify(body).length > reader.maxBody) return json({ error: "Dữ liệu quá lớn", code: "too_large" }, 413);
  let parsed;
  try {
    parsed = reader.parse(body);
  } catch (err) {
    if (err instanceof TarotInputError) return json({ error: err.message, code: "bad_input" }, 400);
    throw err;
  }
  if (!aiConfigured()) return json({ error: reader.offMessage, code: "ai_off" }, 503);

  const { access, keys, newDevice } = await quotaContext(request, kind);
  // Chong spam theo nhip (moi instance): thanh vien da duyet / admin khong gioi han theo ngay nhung van co tran nhip cao hon
  const byIp = throttle(`${kind}:${clientIp(request)}`, unlimited(access) ? (kind === "chat" ? 40 : 20) : kind === "write" || kind === "chat" ? 12 : 6, 10 * 60_000);
  if (!byIp.ok) {
    return json({ error: reader.busy(Math.ceil(byIp.retryAfter / 60)), code: "rate_limited" }, 429, { "Retry-After": String(byIp.retryAfter) });
  }
  const global = throttle("tarot:all", 200, 10 * 60_000);
  if (!global.ok) return json({ error: "Nhiều người đang xem bài quá – thử lại sau ít phút.", code: "busy" }, 429, { "Retry-After": String(global.retryAfter) });

  // Han ngach ngay: giu 1 luot truoc khi goi AI (nguyen tu - bam lien tuc / nhieu tab khong vuot qua)
  let slot;
  try {
    slot = await reserve(keys);
  } catch (err) {
    console.error(`[tarot] quota: ${err?.message || err}`);
    return json({ error: "Chưa kiểm tra được lượt hôm nay – thử lại sau giây lát.", code: "quota_unavailable" }, 503);
  }
  if (!slot.ok) {
    return withDevice(json({
      error: reader.quotaMessage(slot.quota.limit),
      code: "quota_exceeded",
      quota: slot.quota,
    }, 429, { "Retry-After": String(slot.retryAfter) }), newDevice);
  }

  // Pha tro (mac dinh bat): lay "muoi trend" dang co (khong cho lam moi - lam moi chay nen)
  const humor = reader.humor && body.humor !== false;
  let trend = null;
  if (humor) {
    try {
      trend = await getTrends();
    } catch (err) {
      console.error(`[tarot] trend: ${err?.message || err}`);
    }
  }
  try {
    const opts = { humor, slang: humor ? pickSlang(trend, 8) : [] };
    const { reading } = await reader.read(parsed, opts);
    return withDevice(json({ reading, quota: slot.quota }), newDevice);
  } catch (err) {
    await slot.release(); // AI loi -> khong tinh luot
    console.error(`[tarot] ${err?.code || ""} ${err?.message || err}${err?.hint ? ` | ${err.hint}` : ""}`);
    const quota = slot.quota.unlimited ? slot.quota : { ...slot.quota, remaining: slot.quota.remaining + 1 };
    // Chi gap khi Chat AI kem anh / PDF ma server chi co Tokns (doc chu) -> noi ro, khong bao "AI ban"
    if (err?.code === "ai_not_configured") {
      return withDevice(json({ error: "Máy chủ chưa bật AI đọc ảnh / PDF – hãy hỏi bằng chữ hoặc gửi tệp chữ (txt, csv…).", code: "vision_off", quota }, 503), newDevice);
    }
    const error = kind === "chat" ? "AI đang bận, chưa trả lời được – thử lại sau giây lát." : "AI đang bận, chưa luận giải được – thử lại sau giây lát.";
    return withDevice(json({ error, code: err?.code || "ai_error", quota }, 502), newDevice);
  }
}
