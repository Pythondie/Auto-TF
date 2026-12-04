import { NextResponse } from "next/server";
import { guardMutation, setAdminSession } from "@/lib/server";
import { OtpError, consumeOtp } from "@/lib/otp";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

const NO_STORE = { "Cache-Control": "no-store" };

/** Nhap dung OTP -> cookie phien HttpOnly quyen admin. */
export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400, headers: NO_STORE });
  }
  try {
    await consumeOtp(body?.challenge, body?.code);
  } catch (err) {
    if (err instanceof OtpError) {
      if (err.status === 401) await new Promise((r) => setTimeout(r, 800)); // lam cham do ma
      return NextResponse.json({ error: err.message }, { status: err.status, headers: NO_STORE });
    }
    console.error(`[auth] verify: ${err?.message || err}`);
    return NextResponse.json({ error: "Không kiểm tra được mã (Turso lỗi) – thử lại sau." }, { status: 503, headers: NO_STORE });
  }
  const res = NextResponse.json({ ok: true, role: "admin" }, { headers: NO_STORE });
  setAdminSession(res, request);
  return res;
}
