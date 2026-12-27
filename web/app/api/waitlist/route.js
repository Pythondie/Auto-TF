import { NextResponse, after } from "next/server";
import { guardMutation, sendTelegram } from "@/lib/server";
import { throttle } from "@/lib/throttle";
import { isTestEmail, maskEmail, normalizeEmail, parseWaitlist, WAITLIST_SOURCES } from "@/lib/waitlist";
import { joinWaitlist, leaveWaitlist, waitlistStats } from "@/lib/waitlist-db";
import { recordCounts } from "@/lib/metrics-db";
import { metricsStore } from "@/lib/metrics-server";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const fail = (status, error) => NextResponse.json({ ok: false, error }, { status, headers: NO_STORE });

/**
 * Waitlist do nhu cau (chua thu tien, chua gui email): POST { source, email, plan, hp? }
 *   -> ghi (email + nguon la khoa, gui lai = doi goi) + dem su kien "wl" + bao admin qua Telegram (email da che).
 * POST { action: "remove", email, source? } -> go email khoi waitlist (quyen xoa du lieu).
 * Tra loi CHUNG cho dang ky moi / da co -> khong do duoc email nao da dang ky. Middleware: bucket nang 5 / phut / IP.
 */
export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return fail(400, "Dữ liệu không hợp lệ.");
  // Bay bot: o an "hp" nguoi that khong dien -> gia vo thanh cong, khong ghi
  if (body.hp) return NextResponse.json({ ok: true, message: "Đã ghi nhận." }, { headers: NO_STORE });

  let store;
  try {
    store = await metricsStore();
  } catch {
    return fail(503, "Đăng ký tạm thời chưa sẵn sàng, vui lòng thử lại sau.");
  }

  if (body.action === "remove") {
    const email = normalizeEmail(body.email);
    if (!email) return fail(400, "Email chưa đúng định dạng.");
    const source = WAITLIST_SOURCES[body.source] ? body.source : "";
    await leaveWaitlist(store.exec, email, source).catch(() => 0);
    return NextResponse.json({ ok: true, message: "Đã gỡ email khỏi danh sách chờ (nếu có)." }, { headers: NO_STORE });
  }

  const p = parseWaitlist(body);
  if (!p.ok) return fail(400, p.error);
  if (!throttle(`waitlist:${p.email}`, 5, 3600_000).ok) return NextResponse.json({ ok: true, message: "Đã ghi nhận." }, { headers: NO_STORE });
  try {
    const { created } = await joinWaitlist(store.exec, p);
    const test = isTestEmail(p.email);
    if (created && !test) {
      await recordCounts(store.exec, [["wl", p.source, 1]]).catch(() => 0);
      after(async () => {
        try {
          const st = await waitlistStats(store.exec);
          const src = st.sources.find((x) => x.source === p.source);
          const plan = WAITLIST_SOURCES[p.source].plans.find((x) => x.id === p.plan)?.label || p.plan;
          await sendTelegram(`🆕 Waitlist: ${WAITLIST_SOURCES[p.source].label} – ${plan}\n${maskEmail(p.email)}\nNguồn này: ${src?.n ?? "?"} · Tổng: ${st.total}`);
        } catch { /* bao admin la phu - khong anh huong dang ky */ }
      });
    }
    const out = { ok: true, message: "Đã ghi nhận! Chúng tôi sẽ email cho bạn 1 lần khi ra mắt." };
    // Smoke test sau deploy can doc lai so dem de xac nhan da ghi (chi tra cho email kiem thu)
    if (test) out.stats = await waitlistStats(store.exec);
    return NextResponse.json(out, { headers: NO_STORE });
  } catch (err) {
    console.error(`[waitlist] ghi loi - ${err instanceof Error ? err.message : String(err)}`);
    return fail(503, "Đăng ký tạm thời chưa sẵn sàng, vui lòng thử lại sau.");
  }
}
