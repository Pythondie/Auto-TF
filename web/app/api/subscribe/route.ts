import { NextResponse } from "next/server";
import { subscribeEmail, telegramLink } from "@/lib/newsletter/subscribe";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Buoc 1 double opt-in (spec v5 Phase 4.1): POST { channel: "tg" | "email", target? }
 *   - tg    -> { link } mo bot (t.me/<bot>?start=nhantin). Website khong the nhan tin cho nguoi chua bam Start, nen ban ghi
 *              'pending' + tin xac nhan duoc tao khi bot nhan /start nhantin (chat_id that).
 *   - email -> tao 'pending' + token, gui thu xac nhan (Resend). Tra loi chung, khong lo dia chi nao da dang ky.
 * Qua kiem tra trinh duyet cua middleware (header bao mat / Origin) + rate limit theo IP.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { channel?: unknown; target?: unknown } | null;
  if (body?.channel === "tg") {
    const link = await telegramLink();
    if (!link) return NextResponse.json({ ok: false, error: "Bot Telegram tạm thời chưa sẵn sàng." }, { status: 503, headers: NO_STORE });
    return NextResponse.json({ ok: true, link, message: "Mở Telegram, bấm Start rồi bấm “Xác nhận nhận tin”." }, { headers: NO_STORE });
  }
  if (body?.channel === "email") {
    const r = await subscribeEmail(body.target);
    return r.ok
      ? NextResponse.json({ ok: true, message: r.message }, { headers: NO_STORE })
      : NextResponse.json({ ok: false, error: r.message }, { status: r.status, headers: NO_STORE });
  }
  return NextResponse.json({ ok: false, error: "channel phải là tg hoặc email" }, { status: 400, headers: NO_STORE });
}
