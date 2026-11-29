import { NextResponse } from "next/server";
import { findAutomation } from "@/lib/automations";
import { githubError } from "@/lib/github";
import { GH_REF, clientIp, github, guardMutation, requireAdmin, sendTelegram } from "@/lib/server";

export const dynamic = "force-dynamic";

// Kich hoat workflow (workflow_dispatch) - chi cho workflow trong whitelist.
// return_run_details: GitHub tra ve ID cua run vua tao -> giao dien theo doi / huy duoc ngay.
export async function POST(request, { params }) {
  const denied = guardMutation(request);
  if (denied) return denied;
  // Chi admin (cookie phien sau OTP Telegram) - kiem tra o server, khong tin giao dien
  const notAdmin = requireAdmin(request);
  if (notAdmin) return notAdmin;
  const { id } = await params;
  const automation = findAutomation(id);
  if (!automation) return NextResponse.json({ error: "Workflow không có trong danh sách" }, { status: 404 });

  const res = await github(`/actions/workflows/${automation.file}/dispatches`, {
    method: "POST",
    body: JSON.stringify({ ref: GH_REF, return_run_details: true }),
  });
  if (res.status !== 200 && res.status !== 204) {
    return NextResponse.json({ error: await githubError(res) }, { status: 502 });
  }

  let run = null;
  if (res.status === 200) {
    try {
      const data = await res.json();
      if (data.workflow_run_id) {
        run = {
          id: data.workflow_run_id,
          status: "queued",
          conclusion: null,
          event: "workflow_dispatch",
          createdAt: new Date().toISOString(),
          startedAt: null,
          url: data.html_url || null,
        };
      }
    } catch { /* GitHub cu: 204 khong co body */ }
  }

  try {
    await sendTelegram(`▶️ Đã kích hoạt "${automation.name}" từ website (IP: ${clientIp(request)}).`);
  } catch { /* thong bao la phu, khong chan */ }
  return NextResponse.json({ ok: true, run });
}
