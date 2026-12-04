import { NextResponse } from "next/server";
import { findAutomationLive } from "@/lib/workflow-catalog";
import { dispatchWorkflow } from "@/lib/autopilot";
import { clientIp, guardMutation, requireAdmin, sendTelegram } from "@/lib/server";

export const dynamic = "force-dynamic";

// Kich hoat workflow (workflow_dispatch) - chi workflow THAT SU co trong repo (danh muc tu kham pha) va co workflow_dispatch.
// return_run_details: GitHub tra ve ID cua run vua tao -> giao dien theo doi / huy duoc ngay.
export async function POST(request, { params }) {
  const denied = guardMutation(request);
  if (denied) return denied;
  // Chi admin (cookie phien sau OTP Telegram) - kiem tra o server, khong tin giao dien
  const notAdmin = await requireAdmin(request);
  if (notAdmin) return notAdmin;
  const { id } = await params;
  const automation = await findAutomationLive(id);
  if (!automation) return NextResponse.json({ error: "Workflow không có trong repo" }, { status: 404 });

  const result = await dispatchWorkflow(automation);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: automation.dispatchable === false ? 400 : 502 });
  const run = result.run;

  try {
    await sendTelegram(`▶️ Đã kích hoạt "${automation.name}" từ website (IP: ${clientIp(request)}).`);
  } catch { /* thong bao la phu, khong chan */ }
  return NextResponse.json({ ok: true, run });
}
