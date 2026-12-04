import { NextResponse } from "next/server";
import { findAutomationLive } from "@/lib/workflow-catalog";
import { recentRuns, workflowUrl } from "@/lib/github";
import { guardRead, requireAdmin } from "@/lib/server";

export const dynamic = "force-dynamic";

// Lich su 5 lan chay gan nhat cua 1 workflow (drawer chi tiet)
export async function GET(request, { params }) {
  const denied = guardRead(request);
  if (denied) return denied;
  // Chi admin (cookie phien sau OTP Telegram) - kiem tra o server, khong tin giao dien
  const notAdmin = await requireAdmin(request);
  if (notAdmin) return notAdmin;

  const { id } = await params;
  const automation = await findAutomationLive(id);
  if (!automation) return NextResponse.json({ error: "Workflow không có trong repo" }, { status: 404 });

  try {
    const runs = await recentRuns(automation.file, 5);
    return NextResponse.json({
      runs,
      workflowUrl: workflowUrl(automation.file),
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 502 });
  }
}
