// GET  /api/video-transcript -> { enabled } (AI Viet hien / an o "Lay loi thoai tu video").
// POST /api/video-transcript { url } -> { transcript: { text, opening, language, source, url, durationMs, fetchedAt } }
//   Nguon cham (Monid co luc ~60 s): tra ngay 202 { pending: true, job } sau <= 3 s, luot Monid chay nen (after);
//   trinh duyet hoi lai GET /api/video-transcript?job=… (chi hop le khi co ticket do POST tao, 10 phut) toi khi xong.
// Lay loi thoai video YouTube / TikTok qua Monid (mien phi, lib/monid). Khong luu noi dung theo nguoi dung; ket qua
// cache 7 ngay theo video (dung chung). Chong lam dung: bucket "heavy" 5 / phut / IP (middleware) + 8 lan / ngay / IP
// (bo nho instance) + han muc rieng cua tinh nang (60 / ngay, lib/monid/core.ts).
import { NextResponse } from "next/server";
import { clientIp, guardMutation, guardRead } from "@/lib/server";
import { throttle } from "@/lib/throttle";
import { hasTicket, MonidError, monidEnabled, setTicket, startOrJoin } from "@/lib/monid/server";
import { parseVideo, videoTranscript } from "@/lib/monid/transcript";

export const dynamic = "force-dynamic";
// KHONG dat maxDuration rieng: moi gia tri moi = 1 nhom function moi tren Vercel (Hobby toi da 12 / deployment).
// Mac dinh du an = 300 s (fluid compute) -> du cho luot Monid chay nen (after) toi ~110 s.

const NO_STORE = { "Cache-Control": "no-store" };
const json = (data, status = 200, headers = {}) => NextResponse.json(data, { status, headers: { ...NO_STORE, ...headers } });
const PER_IP_DAY = 8;
const WAIT_MS = 3000;
const TICKET_TTL_S = 600;
const MAX_BODY = 2048;

const FAIL = {
  quota: [429, "Đã hết lượt lấy lời thoại miễn phí lúc này. Lượt mới có mỗi ngày lúc 7:00 sáng – vui lòng thử lại sau."],
  cooldown: [429, "Nguồn đang tạm nghỉ vì quá nhiều yêu cầu – thử lại sau ít phút."],
  rate_limited: [429, "Nguồn đang tạm nghỉ vì quá nhiều yêu cầu – thử lại sau ít phút."],
  timeout: [504, "Nguồn trả lời chậm – thử lại sau ít phút."],
  bad_input: [400, "Link video chưa đúng – hãy dán link video YouTube hoặc TikTok công khai."],
};

const jobId = (ref) => `${ref.source}|${ref.video}`;

/** "youtube|dQw4w9WgXcQ" -> ref (chi chap nhan dang chuan hoa do chinh server tra ve). */
function parseJob(job) {
  if (typeof job !== "string" || job.length > 600) return null;
  const i = job.indexOf("|");
  const ref = i > 0 ? parseVideo(job.slice(i + 1)) : null;
  return ref && jobId(ref) === job ? ref : null;
}

/** Ket qua 1 lan cho: xong -> 200 / 422; chua xong -> 202 { pending, job }; loi -> ma loi + code. */
async function answer(ref) {
  try {
    const got = await startOrJoin(`transcript:${jobId(ref)}`, () => videoTranscript(ref), WAIT_MS);
    if (!got.done) return json({ pending: true, job: jobId(ref) }, 202);
    if (!got.value) return json({ error: "Video này không có phụ đề hoặc lời thoại công khai để lấy.", code: "no_caption" }, 422);
    return json({ transcript: got.value });
  } catch (err) {
    const code = err instanceof MonidError ? err.code : "upstream";
    if (!(err instanceof MonidError)) console.error("[video-transcript] lỗi không xác định");
    const [status, message] = FAIL[code] ?? [502, "Chưa lấy được lời thoại – vui lòng thử lại sau."];
    return json({ error: message, code }, status);
  }
}

export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  const job = new URL(request.url).searchParams.get("job");
  if (job === null) return json({ enabled: monidEnabled() });
  if (!monidEnabled()) return json({ error: "Tính năng chưa được bật.", code: "disabled" }, 404);
  const ref = parseJob(job);
  // Chi hoi lai tac vu do POST (da qua CSRF + gioi han / IP) tao -> GET khong the dung de chay video tuy y
  if (!ref || !(await hasTicket(`transcript:${job}`))) return json({ error: "Phiên lấy lời thoại đã hết hạn – bấm lấy lại.", code: "no_job" }, 410);
  return answer(ref);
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
  if (!ref) return json({ error: "Dán link video YouTube (youtube.com / youtu.be / Shorts) hoặc TikTok (tiktok.com/@…/video/…).", code: "bad_url" }, 400);

  const t = throttle(`video-transcript:${clientIp(request)}`, PER_IP_DAY, 86_400_000);
  if (!t.ok) return json({ error: `Mỗi người lấy được ${PER_IP_DAY} video mỗi ngày – vui lòng quay lại sau.`, code: "ip_limit" }, 429, { "Retry-After": String(t.retryAfter) });

  await setTicket(`transcript:${jobId(ref)}`, TICKET_TTL_S);
  return answer(ref);
}
