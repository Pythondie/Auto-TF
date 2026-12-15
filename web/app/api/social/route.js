// Tien ich TikTok + Instagram - 1 route duy nhat (Vercel Hobby toi da 12 function; route khong dat maxDuration -> nhom mac dinh).
// GET  /api/social                 -> { enabled } (thieu MONID_API_KEY -> an tien ich).
// POST /api/social { action, platform?, value, sort? }
//        action = account (platform tiktok|instagram, value @tai khoan / link trang ca nhan)
//               | reels   (instagram, value @tai khoan)
//               | post    (value link bai TikTok / Instagram) -> so lieu + binh luan
//               | transcript (value link video TikTok) -> loi thoai
//               | search  (value tu khoa, sort relevance|most-liked|date-posted) -> video TikTok
//      -> 200 { data } | 202 { pending: true, job } (nguon cham: chay nen, trinh duyet hoi lai GET ?job=…)
// GET  /api/social?job=…            -> nhu tren (chi hop le khi co ticket do POST tao, 10 phut).
// Chong lam dung: bucket "heavy" 5 / phut / IP (middleware, POST) + 15 lan / ngay / IP + han tinh nang "social" 45 / ngay
// (lib/monid/core.ts). Ket qua cache 6 gio theo tai khoan / link / tu khoa (dung chung). Khong luu gi theo nguoi dung.
import { NextResponse } from "next/server";
import { clientIp, guardMutation, guardRead } from "@/lib/server";
import { throttle } from "@/lib/throttle";
import { backingOff, hasTicket, lastFailure, markFailed, MonidError, monidEnabled, setTicket, startOrJoin } from "@/lib/monid/server";
import { jobId, parseJob, toJob } from "@/lib/monid/social-core";
import { instagramReels, socialAccount, socialPostInfo, tiktokSearch, tiktokTranscript } from "@/lib/monid/social";

export const dynamic = "force-dynamic";
// KHONG dat maxDuration rieng: moi gia tri moi = 1 nhom function moi tren Vercel (Hobby toi da 12 / deployment).

const NO_STORE = { "Cache-Control": "no-store" };
const json = (data, status = 200, headers = {}) => NextResponse.json(data, { status, headers: { ...NO_STORE, ...headers } });
const PER_IP_DAY = 15;
const WAIT_MS = 3000;
const TICKET_TTL_S = 600;
const MAX_BODY = 2048;

const FAIL = {
  quota: [429, "Đã hết lượt tra cứu miễn phí hôm nay. Lượt mới có mỗi ngày lúc 7:00 sáng – vui lòng quay lại sau."],
  cooldown: [429, "Nguồn đang tạm nghỉ vì quá nhiều yêu cầu – thử lại sau ít phút."],
  rate_limited: [429, "Nguồn đang tạm nghỉ vì quá nhiều yêu cầu – thử lại sau ít phút."],
  timeout: [504, "Nguồn trả lời chậm – thử lại sau ít phút."],
  bad_input: [400, "Không đọc được tài khoản / link này – kiểm tra lại rồi thử lại."],
};

const EMPTY = {
  account: "Không tìm thấy tài khoản này, hoặc tài khoản đang để riêng tư.",
  transcript: "Video này không có lời thoại hoặc phụ đề công khai để lấy.",
};

/** Chay tac vu (da chuan hoa). Tra du lieu hoac null (khong co ket qua). */
function work(job) {
  switch (job.action) {
    case "account": return socialAccount(job.platform, job.handle);
    case "reels": return instagramReels(job.handle);
    case "post": return socialPostInfo(job.post);
    case "transcript": return tiktokTranscript(job.post.url);
    case "search": return tiktokSearch(job.query, job.sort);
    default: return Promise.resolve(null);
  }
}

function fail(code) {
  const [status, message] = FAIL[code] ?? [502, "Chưa lấy được dữ liệu – vui lòng thử lại sau."];
  return json({ error: message, code }, status);
}

/** Ket qua 1 lan cho: xong -> 200 / 404 (khong co ket qua); chua xong -> 202 { pending, job }; loi -> ma loi + code. */
async function answer(job) {
  const id = jobId(job);
  const key = `social:${id}`;
  // Vua loi (vd. nguon nghi / het luot) -> bao ngay, khong goi lai lien tuc
  if (backingOff(key)) return fail(lastFailure(key) ?? "upstream");
  try {
    const got = await startOrJoin(key, async () => {
      try {
        return await work(job);
      } catch (err) {
        markFailed(key, err);
        throw err;
      }
    }, WAIT_MS);
    if (!got.done) return json({ pending: true, job: id }, 202);
    if (!got.value) return json({ error: EMPTY[job.action] ?? "Không có dữ liệu.", code: "empty" }, 404);
    return json({ data: got.value });
  } catch (err) {
    if (!(err instanceof MonidError)) console.error("[social] lỗi không xác định");
    return fail(err instanceof MonidError ? err.code : "upstream");
  }
}

export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  const job = new URL(request.url).searchParams.get("job");
  if (job === null) return json({ enabled: monidEnabled() });
  if (!monidEnabled()) return json({ error: "Tính năng chưa được bật.", code: "disabled" }, 404);
  const parsed = parseJob(job);
  // Chi hoi lai tac vu do POST (da qua CSRF + gioi han / IP) tao -> GET khong the dung de tra cuu tuy y
  if (!parsed || !(await hasTicket(`social:${job}`))) return json({ error: "Phiên tra cứu đã hết hạn – bấm tra lại.", code: "no_job" }, 410);
  return answer(parsed);
}

const BAD = {
  account: "Nhập tên tài khoản (vd. @nasa) hoặc dán link trang cá nhân TikTok / Instagram.",
  reels: "Nhập tên tài khoản Instagram (vd. @netflix).",
  post: "Dán link bài TikTok (tiktok.com/@…/video/…) hoặc Instagram (instagram.com/p/… hay /reel/…).",
  transcript: "Lời thoại hiện chỉ hỗ trợ video TikTok – dán link tiktok.com/@…/video/….",
  search: "Nhập từ khóa từ 2 đến 100 ký tự.",
};

export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
  if (!monidEnabled()) return json({ error: "Tính năng chưa được bật.", code: "disabled" }, 404);

  let body;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY) return json({ error: "Yêu cầu quá lớn." }, 413);
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Dữ liệu không hợp lệ." }, 400);
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return json({ error: "Dữ liệu không hợp lệ." }, 400);
  const job = toJob({ action: body.action, platform: body.platform, value: body.value, sort: body.sort });
  if (!job) return json({ error: BAD[body.action] ?? "Yêu cầu không hợp lệ.", code: "bad_input" }, 400);

  const t = throttle(`social:${clientIp(request)}`, PER_IP_DAY, 86_400_000);
  if (!t.ok) return json({ error: `Mỗi người tra được ${PER_IP_DAY} lần mỗi ngày – vui lòng quay lại sau.`, code: "ip_limit" }, 429, { "Retry-After": String(t.retryAfter) });

  await setTicket(`social:${jobId(job)}`, TICKET_TTL_S);
  return answer(job);
}
