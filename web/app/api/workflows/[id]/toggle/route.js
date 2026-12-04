import { NextResponse } from "next/server";
import { findAutomationLive } from "@/lib/workflow-catalog";
import { githubError, invalidate } from "@/lib/github";
import { clientIp, github, guardMutation, requireAdmin, sendTelegram } from "@/lib/server";

export const dynamic = "force-dynamic";

// Bat / tat workflow tren GitHub (PUT .../enable | .../disable).
// Chi ap dung cho workflow chay theo lich (cron) trong whitelist. Workflow deploy KHONG duoc tat
// tu chinh trang nay (tranh tu khoa duong cap nhat website).
export async function POST(request, { params }) {
  const denied = guardMutation(request);
  if (denied) return denied;
  // Chi admin (cookie phien sau OTP Telegram) - kiem tra o server, khong tin giao dien
  const notAdmin = await requireAdmin(request);
  if (notAdmin) return notAdmin;
  const { id } = await params;
  const automation = await findAutomationLive(id);
  if (!automation) return NextResponse.json({ error: "Workflow không có trong repo" }, { status: 404 });
  if (automation.trigger !== "cron") {
    return NextResponse.json({ error: "Chỉ bật/tắt được workflow chạy theo lịch" }, { status: 400 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }
  if (typeof body?.enabled !== "boolean") return NextResponse.json({ error: "Thiếu trường enabled" }, { status: 400 });

  const action = body.enabled ? "enable" : "disable";
  const res = await github(`/actions/workflows/${automation.file}/${action}`, { method: "PUT" });
  if (res.status !== 204 && res.status !== 200) {
    return NextResponse.json({ error: await githubError(res) }, { status: 502 });
  }
  invalidate("workflow-states");

  try {
    await sendTelegram(`${body.enabled ? "🟢 Đã BẬT" : "⏸️ Đã TẮT"} lịch tự động "${automation.name}" từ website (IP: ${clientIp(request)}).`);
  } catch { /* bo qua */ }
  return NextResponse.json({ ok: true, state: body.enabled ? "active" : "disabled_manually" });
}
