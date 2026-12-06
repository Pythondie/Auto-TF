import { NextResponse } from "next/server";
import { CODE_TTL_SECONDS, clientIp, configStatus, guardMutation, sendTelegram } from "@/lib/server";
import { OTP_COOLDOWN_SECONDS, OtpError, issueOtp, revokeOtp } from "@/lib/otp";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * "Gui ma qua Telegram": sinh OTP 6 so (5 phut), luu hash tren Turso (admin_otp), gui ve ADMIN_TELEGRAM_ID.
 * Chong spam: toi da 1 ma / 60 giay (dung chung moi instance qua Turso).
 */
export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
  const cfg = configStatus();
  if (!cfg.github || !cfg.telegram) {
    return NextResponse.json({ error: "Server chưa cấu hình GH_PAT / Telegram." }, { status: 503, headers: NO_STORE });
  }

  let issued;
  try {
    issued = await issueOtp(clientIp(request));
  } catch (err) {
    if (err instanceof OtpError) {
      const headers = { ...NO_STORE, ...(err.extra.retryAfter ? { "Retry-After": String(err.extra.retryAfter) } : {}) };
      return NextResponse.json({ error: err.message, retryAfter: err.extra.retryAfter }, { status: err.status, headers });
    }
    console.error(`[auth] issue: ${err?.message || err}`);
    return NextResponse.json({ error: "Không tạo được mã (Turso lỗi) – thử lại sau." }, { status: 503, headers: NO_STORE });
  }

  try {
    await sendTelegram(
      `🔐 Mã OTP admin Website của Trọng Đại: ${issued.code}\n` +
      `Hết hạn sau ${CODE_TTL_SECONDS / 60} phút · dùng 1 lần. IP: ${clientIp(request)}\n` +
      `Không phải bạn? Bỏ qua tin nhắn này.`,
    );
  } catch (err) {
    await revokeOtp(issued);
    return NextResponse.json({ error: `Không gửi được Telegram: ${err.message}` }, { status: 502, headers: NO_STORE });
  }
  return NextResponse.json(
    { challenge: issued.challenge, expiresIn: CODE_TTL_SECONDS, cooldown: OTP_COOLDOWN_SECONDS, store: issued.store },
    { headers: NO_STORE },
  );
}
