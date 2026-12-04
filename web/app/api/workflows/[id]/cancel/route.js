import { NextResponse } from "next/server";
import { findAutomationLive } from "@/lib/workflow-catalog";
import { githubError, workflowPath } from "@/lib/github";
import { clientIp, github, guardMutation, requireAdmin, sendTelegram } from "@/lib/server";

export const dynamic = "force-dynamic";

// Huy 1 run dang chay. Chi huy duoc run THUOC workflow trong whitelist.
export async function POST(request, { params }) {
  const denied = guardMutation(request);
  if (denied) return denied;
  // Chi admin (cookie phien sau OTP Telegram) - kiem tra o server, khong tin giao dien
  const notAdmin = await requireAdmin(request);
  if (notAdmin) return notAdmin;
  const { id } = await params;
  const automation = await findAutomationLive(id);
  if (!automation) return NextResponse.json({ error: "Workflow không có trong repo" }, { status: 404 });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }
  const runId = String(body?.runId ?? "");
  if (!/^\d{1,20}$/.test(runId)) return NextResponse.json({ error: "runId không hợp lệ" }, { status: 400 });

  // Xac minh run thuoc dung workflow (khong cho huy run cua workflow khac qua ID tuy y)
  const check = await github(`/actions/runs/${runId}`);
  if (check.status === 404) return NextResponse.json({ error: "Không tìm thấy run" }, { status: 404 });
  if (!check.ok) return NextResponse.json({ error: await githubError(check) }, { status: 502 });
  const run = await check.json();
  if (String(run.path || "").split("@")[0] !== workflowPath(automation.file)) {
    return NextResponse.json({ error: "Run không thuộc workflow này" }, { status: 403 });
  }
  if (run.status === "completed") {
    return NextResponse.json({ error: "Run đã kết thúc, không cần hủy" }, { status: 409 });
  }

  const res = await github(`/actions/runs/${runId}/cancel`, { method: "POST" });
  if (res.status === 409) {
    return NextResponse.json({ error: "GitHub không thể hủy run này lúc này" }, { status: 409 });
  }
  if (res.status !== 202 && res.status !== 200 && res.status !== 204) {
    return NextResponse.json({ error: await githubError(res) }, { status: 502 });
  }

  try {
    await sendTelegram(`⏹️ Đã yêu cầu hủy "${automation.name}" run #${run.run_number} từ website (IP: ${clientIp(request)}).`);
  } catch { /* bo qua */ }
  return NextResponse.json({ ok: true });
}
