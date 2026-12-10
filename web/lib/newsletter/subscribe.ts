// Dang ky nhan ban tin (buoc 1 double opt-in) dung chung cho POST /api/subscribe va form tren trang /nhan-tin.
import "server-only";
import { botUsername } from "@/lib/telegram";
import { throttle } from "@/lib/throttle";
import { emailConfigured, pushDb, sendConfirmEmail } from "./server";
import { normalizeEmail, requestSubscription } from "./subscriber";

export type SubscribeResult = { ok: true; message: string; link?: string } | { ok: false; status: number; message: string };

/** Link mo bot Telegram voi payload "nhantin" -> bot tao ban ghi pending + nut xac nhan. */
export async function telegramLink(): Promise<string | null> {
  try {
    const u = await botUsername();
    return u ? `https://t.me/${u}?start=nhantin` : null;
  } catch {
    return null;
  }
}

// Cau tra loi CHUNG cho moi truong hop hop le (moi / da dang ky / vua gui) -> khong do duoc email nao da dang ky
const SENT = "Nếu địa chỉ hợp lệ, thư xác nhận đã được gửi. Mở thư và bấm “Xác nhận” để bắt đầu nhận bản tin.";

export async function subscribeEmail(raw: unknown): Promise<SubscribeResult> {
  const email = normalizeEmail(raw);
  if (!email) return { ok: false, status: 400, message: "Địa chỉ email không hợp lệ." };
  if (!emailConfigured()) return { ok: false, status: 503, message: "Bản tin qua email chưa mở – hãy nhận qua Telegram." };
  const exec = pushDb();
  if (!exec) return { ok: false, status: 503, message: "Đăng ký tạm thời chưa sẵn sàng, vui lòng thử lại sau." };
  // Lop phu trong bo nho instance: 3 lan / gio / dia chi (DB da chan gui lai < 10 phut)
  if (!throttle(`subscribe:${email}`, 3, 3600_000).ok) return { ok: true, message: SENT };
  try {
    const out = await requestSubscription(exec, "email", email);
    if (out.kind === "created" || out.kind === "resent") {
      const sent = await sendConfirmEmail(email, out.token);
      if (sent !== "ok") return { ok: false, status: 502, message: "Chưa gửi được thư xác nhận, vui lòng thử lại sau ít phút." };
    }
    return { ok: true, message: SENT };
  } catch (err) {
    console.error(`[push] đăng ký email lỗi – ${err instanceof Error ? err.message : String(err)}`);
    return { ok: false, status: 503, message: "Đăng ký tạm thời chưa sẵn sàng, vui lòng thử lại sau." };
  }
}
