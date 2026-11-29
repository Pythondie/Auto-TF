import { NextResponse } from "next/server";
import { findAutomation } from "@/lib/automations";
import { GH_REF, clientIp, github, isAuthenticated, sameOrigin, sendTelegram } from "@/lib/server";

export const dynamic = "force-dynamic";

// Kich hoat workflow (workflow_dispatch) - chi cho workflow trong whitelist
export async function POST(request, { params }) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Origin không hợp lệ" }, { status: 403 });
  if (!isAuthenticated(request)) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  const { id } = await params;
  const automation = findAutomation(id);
  if (!automation) return NextResponse.json({ error: "Workflow không có trong danh sách" }, { status: 404 });

  const res = await github(`/actions/workflows/${automation.file}/dispatches`, {
    method: "POST",
    body: JSON.stringify({ ref: GH_REF }),
  });
  if (res.status !== 204 && res.status !== 200) {
    let detail = "";
    try {
      detail = (await res.json()).message || "";
    } catch { /* bo qua */ }
    const hint = res.status === 403 || res.status === 404
      ? " (GH_PAT cần quyền Actions: Read and write / scope 'workflow')" : "";
    return NextResponse.json({ error: `GitHub HTTP ${res.status}: ${detail}${hint}` }, { status: 502 });
  }
  try {
    await sendTelegram(`▶️ Đã kích hoạt "${automation.name}" từ website (IP: ${clientIp(request)}).`);
  } catch { /* thong bao la phu, khong chan */ }
  return NextResponse.json({ ok: true });
}
