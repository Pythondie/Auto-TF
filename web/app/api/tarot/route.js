// POST /api/tarot { question?, spread, cards: [{ id, reversed }], humor? } -> AI luan giai trai bai Tarot (cong khai + CSRF).
// humor (mac dinh true): AI chen tu long / meme dang hot cua gioi tre (lib/trend-slang, lam moi nen 6 gio / lan).
// Moi lan goi ton 1 luot AI -> gioi han rieng theo IP (ngoai rate limit 60/phut cua middleware) + tran chung moi instance.
// Khong luu cau hoi / ket qua tren may chu.
import { NextResponse } from "next/server";
import { clientIp, guardMutation } from "@/lib/server";
import { throttle } from "@/lib/throttle";
import { aiConfigured } from "@/lib/ai";
import { TarotInputError, parseReading, readTarot } from "@/lib/tarot-ai";
import { getTrends, pickSlang } from "@/lib/trend-slang";

export const dynamic = "force-dynamic";
export const maxDuration = 40;

const NO_STORE = { "Cache-Control": "no-store" };
const json = (data, status = 200, headers = {}) => NextResponse.json(data, { status, headers: { ...NO_STORE, ...headers } });
const MAX_BODY = 4 * 1024;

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
  let parsed;
  try {
    parsed = parseReading(body);
  } catch (err) {
    if (err instanceof TarotInputError) return json({ error: err.message, code: "bad_input" }, 400);
    throw err;
  }
  if (!aiConfigured()) return json({ error: "AI luận giải đang tạm tắt – bạn vẫn xem được giải nghĩa từng lá bên dưới.", code: "ai_off" }, 503);

  const byIp = throttle(`tarot:${clientIp(request)}`, 6, 10 * 60_000);
  if (!byIp.ok) {
    return json({ error: `Bạn hỏi hơi dồn dập – tĩnh tâm ${Math.ceil(byIp.retryAfter / 60)} phút rồi rút tiếp nhé.`, code: "rate_limited" }, 429, { "Retry-After": String(byIp.retryAfter) });
  }
  const global = throttle("tarot:all", 200, 10 * 60_000);
  if (!global.ok) return json({ error: "Nhiều người đang xem bài quá – thử lại sau ít phút.", code: "busy" }, 429, { "Retry-After": String(global.retryAfter) });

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
    const { reading } = await readTarot(parsed, { humor, slang: humor ? pickSlang(trend, 8) : [] });
    return json({ reading, trend: trend ? { at: trend.at, source: trend.source, fresh: trend.fresh, topics: trend.topics.slice(0, 5) } : null });
  } catch (err) {
    console.error(`[tarot] ${err?.code || ""} ${err?.message || err}${err?.hint ? ` | ${err.hint}` : ""}`);
    return json({ error: "AI đang bận, chưa luận giải được – thử lại sau giây lát.", code: err?.code || "ai_error" }, 502);
  }
}
