import { NextResponse } from "next/server";
import { findAutomation } from "@/lib/automations";
import { recentRuns, workflowUrl } from "@/lib/github";
import { guardRead, isAuthenticated } from "@/lib/server";

export const dynamic = "force-dynamic";

// Lich su 5 lan chay gan nhat cua 1 workflow (drawer chi tiet)
export async function GET(request, { params }) {
  const denied = guardRead(request);
  if (denied) return denied;
  if (!isAuthenticated(request)) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const { id } = await params;
  const automation = findAutomation(id);
  if (!automation) return NextResponse.json({ error: "Workflow không có trong danh sách" }, { status: 404 });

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
