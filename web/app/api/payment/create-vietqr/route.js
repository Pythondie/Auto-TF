import { NextResponse } from "next/server";
import { dbConfigured } from "@/lib/db";
import { MemberError, requireMember } from "@/lib/members";
import { createPaymentRequest, publicRequest } from "@/lib/payments";
import { clientIp, guardMutation, isAdmin } from "@/lib/server";
import { throttle } from "@/lib/throttle";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

const NO_STORE = { "Cache-Control": "no-store" };
const fail = (status, error, extra = {}) => {
  const headers = { ...NO_STORE, ...(extra.retryAfter ? { "Retry-After": String(extra.retryAfter) } : {}) };
  return NextResponse.json({ error, ...extra }, { status, headers });
};

/**
 * Tao ma VietQR nang cap VIP cho thanh vien dang nhap. Tra { reused, request: { id, amount, content, status, qr } }.
 * Chong spam (ngoai rate limit 60/phut/IP cua middleware):
 *  - bat buoc dang nhap Telegram + CSRF + Origin (guardMutation)
 *  - toi da 5 lan / 10 phut / IP va 3 lan / 10 phut / thanh vien (bo nho instance)
 *  - dang co ma pending -> tra lai ma cu; toi da 5 ma moi / thanh vien / ngay; 40 ma moi / gio toan he thong (Turso)
 */
export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
  if (await isAdmin(request)) return fail(400, "Tài khoản admin đã có toàn quyền – không cần mua VIP.");
  if (!dbConfigured()) return fail(503, "Chưa cấu hình Turso");

  const ip = clientIp(request);
  const byIp = throttle(`vietqr:${ip}`, 5, 10 * 60_000);
  if (!byIp.ok) return fail(429, "Bạn tạo mã quá nhiều lần – đợi vài phút.", { retryAfter: byIp.retryAfter });

  try {
    const { access, denied: notMember } = await requireMember(request);
    if (notMember) return notMember;
    const byUser = throttle(`vietqr-user:${access.user.id}`, 3, 10 * 60_000);
    if (!byUser.ok) return fail(429, "Bạn tạo mã quá nhiều lần – đợi vài phút.", { retryAfter: byUser.retryAfter });

    const { request: req, reused, config } = await createPaymentRequest(access.user, ip);
    return NextResponse.json({ reused, request: publicRequest(req, config) }, { headers: NO_STORE });
  } catch (err) {
    if (err instanceof MemberError) return fail(err.status, err.message, err.extra);
    console.error(`[payment] create: ${err?.message || err}`);
    return fail(503, "Không tạo được mã thanh toán (Turso lỗi) – thử lại sau.");
  }
}
