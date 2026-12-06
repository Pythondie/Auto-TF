// POST /api/tarot { question?, spread, cards: [{ id, reversed }], humor? } -> AI luan giai trai bai Tarot (cong khai + CSRF).
// POST /api/tarot { kind: "iching", question?, lines: [6..9 x6], humor? } -> AI luan giai que Kinh Dich (luot rieng).
// GET  /api/tarot[?kind=iching] -> { quota } so luot AI con lai hom nay cua Tarot / Kinh Dich.
// Han ngach (lib/tarot-quota): Tarot va Kinh Dich dem RIENG - khach / thanh vien thuong 3 luot moi loai moi ngay
// (00:00 gio VN), VIP + admin khong gioi han.
// humor (mac dinh true): AI chen tu long / meme dang hot cua gioi tre (lib/trend-slang, lam moi nen 6 gio / lan).
// Moi lan goi ton 1 luot AI -> gioi han rieng theo IP (ngoai rate limit 60/phut cua middleware) + tran chung moi instance.
// Khong luu cau hoi / ket qua tren may chu.
import { NextResponse } from "next/server";
import { clientIp, cookieOptions, guardMutation, guardRead } from "@/lib/server";
import { accessOf } from "@/lib/members";
import { DEVICE_COOKIE, FREE_PER_DAY, newDeviceId, quotaKeys, quotaKind, quotaStatus, reserve, unlimited, validDeviceId } from "@/lib/tarot-quota";
import { throttle } from "@/lib/throttle";
import { aiConfigured } from "@/lib/ai";
import { TarotInputError, parseReading, readTarot } from "@/lib/tarot-ai";
import { parseCast, readIching } from "@/lib/iching-ai";
import { getTrends, pickSlang } from "@/lib/trend-slang";

export const dynamic = "force-dynamic";
export const maxDuration = 40;

const NO_STORE = { "Cache-Control": "no-store" };
const json = (data, status = 200, headers = {}) => NextResponse.json(data, { status, headers: { ...NO_STORE, ...headers } });
const MAX_BODY = 4 * 1024;
const DEVICE_MAX_AGE = 400 * 86400;

/** Quyen + cac bo dem luot cua request. Cookie thiet bi moi (khach lan dau) -> tra kem de route dat vao response. */
async function quotaContext(request, kind) {
  let access;
  try {
    access = await accessOf(request);
  } catch {
    access = { role: "guest", vip: false, user: null }; // Turso loi khi doc quyen -> tinh nhu khach (an toan: co gioi han)
  }
  const current = request.cookies.get(DEVICE_COOKIE)?.value;
  const deviceId = validDeviceId(current) ? current : newDeviceId();
  return { access, keys: quotaKeys(access, { deviceId, ip: clientIp(request) }, kind), newDevice: deviceId !== current ? deviceId : null };
}

function withDevice(response, newDevice) {
  if (newDevice) response.cookies.set(DEVICE_COOKIE, newDevice, cookieOptions(DEVICE_MAX_AGE));
  return response;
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
    quota = { unlimited: false, limit: FREE_PER_DAY, remaining: null };
  }
  return withDevice(json({ quota }), newDevice);
}

export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;

  let body;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return json({ error: "Dữ liệu quá lớn", code: "too_large" }, 413);
    body = JSON.parse(text || "{}");
  } catch {
    return json({ error: "JSON không hợp lệ", code: "bad_json" }, 400);
  }
  const iching = body?.kind === "iching";
  let parsed;
  try {
    parsed = iching ? parseCast(body) : parseReading(body);
  } catch (err) {
    if (err instanceof TarotInputError) return json({ error: err.message, code: "bad_input" }, 400);
    throw err;
  }
  if (!aiConfigured()) return json({ error: `AI luận giải đang tạm tắt – bạn vẫn xem được ${iching ? "lời quẻ" : "giải nghĩa từng lá"} bên dưới.`, code: "ai_off" }, 503);

  const kind = iching ? "iching" : "tarot";
  const { access, keys, newDevice } = await quotaContext(request, kind);
  // Chong spam theo nhip (moi instance): VIP / admin khong gioi han theo ngay nhung van co tran nhip cao hon
  const byIp = throttle(`${kind}:${clientIp(request)}`, unlimited(access) ? 20 : 6, 10 * 60_000);
  if (!byIp.ok) {
    return json({ error: `Bạn hỏi hơi dồn dập – tĩnh tâm ${Math.ceil(byIp.retryAfter / 60)} phút rồi rút tiếp nhé.`, code: "rate_limited" }, 429, { "Retry-After": String(byIp.retryAfter) });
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
      error: `Hôm nay bạn đã dùng hết ${slot.quota.limit} lượt ${iching ? "luận quẻ Kinh Dịch" : "luận giải Tarot"} bằng AI miễn phí. Quay lại sau 0 giờ, hoặc nâng cấp VIP để hỏi không giới hạn.`,
      code: "quota_exceeded",
      quota: slot.quota,
    }, 429, { "Retry-After": String(slot.retryAfter) }), newDevice);
  }

  // Pha tro (mac dinh bat): lay "muoi trend" dang co (khong cho lam moi - lam moi chay nen)
  const humor = body.humor !== false;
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
    const { reading } = iching ? await readIching(parsed, opts) : await readTarot(parsed, opts);
    return withDevice(json({ reading, quota: slot.quota }), newDevice);
  } catch (err) {
    await slot.release(); // AI loi -> khong tinh luot
    console.error(`[tarot] ${err?.code || ""} ${err?.message || err}${err?.hint ? ` | ${err.hint}` : ""}`);
    const quota = slot.quota.unlimited ? slot.quota : { ...slot.quota, remaining: slot.quota.remaining + 1 };
    return withDevice(json({ error: "AI đang bận, chưa luận giải được – thử lại sau giây lát.", code: err?.code || "ai_error", quota }, 502), newDevice);
  }
}
