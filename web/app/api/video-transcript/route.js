// GET  /api/video-transcript -> { enabled } (AI Viet hien / an o "Lay loi thoai tu video").
// POST /api/video-transcript { url } -> { transcript: { text, opening, language, source, url, durationMs, fetchedAt } }
// Lay loi thoai video YouTube / TikTok qua Monid (mien phi, lib/monid). Khong luu noi dung theo nguoi dung; ket qua
// cache 7 ngay theo video (dung chung). Chong lam dung: bucket "heavy" 5 / phut / IP (middleware) + 8 lan / ngay / IP
// (bo nho instance) + han muc rieng cua tinh nang (60 / ngay, lib/monid/core.ts).
import { NextResponse } from "next/server";
import { clientIp, guardMutation, guardRead } from "@/lib/server";
import { throttle } from "@/lib/throttle";
import { MonidError, monidEnabled } from "@/lib/monid/server";
import { parseVideo, videoTranscript } from "@/lib/monid/transcript";

export const dynamic = "force-dynamic";
export const maxDuration = 45;

const NO_STORE = { "Cache-Control": "no-store" };
const json = (data, status = 200, headers = {}) => NextResponse.json(data, { status, headers: { ...NO_STORE, ...headers } });
const PER_IP_DAY = 8;
const MAX_BODY = 2048;

const FAIL = {
  quota: [429, "Đã hết lượt lấy lời thoại miễn phí lúc này. Lượt mới có mỗi ngày lúc 7:00 sáng – vui lòng thử lại sau."],
  cooldown: [429, "Nguồn đang tạm nghỉ vì quá nhiều yêu cầu – thử lại sau ít phút."],
  rate_limited: [429, "Nguồn đang tạm nghỉ vì quá nhiều yêu cầu – thử lại sau ít phút."],
  timeout: [504, "Nguồn trả lời chậm – thử lại sau ít phút."],
  bad_input: [400, "Link video chưa đúng – hãy dán link video YouTube hoặc TikTok công khai."],
};

export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  return json({ enabled: monidEnabled() });
}

export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
  if (!monidEnabled()) return json({ error: "Tính năng chưa được bật." }, 404);

  let body;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY) return json({ error: "Yêu cầu quá lớn." }, 413);
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Dữ liệu không hợp lệ." }, 400);
  }
  const ref = parseVideo(typeof body?.url === "string" ? body.url : "");
  if (!ref) return json({ error: "Dán link video YouTube (youtube.com / youtu.be / Shorts) hoặc TikTok (tiktok.com/@…/video/…)." }, 400);

  const t = throttle(`video-transcript:${clientIp(request)}`, PER_IP_DAY, 86_400_000);
  if (!t.ok) return json({ error: `Mỗi người lấy được ${PER_IP_DAY} video mỗi ngày – vui lòng quay lại sau.`, code: "ip_limit" }, 429, { "Retry-After": String(t.retryAfter) });

  try {
    const transcript = await videoTranscript(ref);
    if (!transcript) return json({ error: "Video này không có phụ đề hoặc lời thoại công khai để lấy." }, 422);
    return json({ transcript });
  } catch (err) {
    const code = err instanceof MonidError ? err.code : "upstream";
    if (!(err instanceof MonidError)) console.error("[video-transcript] lỗi không xác định");
    const [status, message] = FAIL[code] ?? [502, "Chưa lấy được lời thoại – vui lòng thử lại sau."];
    return json({ error: message, code }, status);
  }
}
