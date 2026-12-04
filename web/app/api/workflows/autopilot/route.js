import { NextResponse } from "next/server";
import { findAutomationLive } from "@/lib/workflow-catalog";
import { AutopilotError, addSchedule, cancelSchedule, readAutopilot, setRetry } from "@/lib/autopilot";
import { guardMutation, requireAdmin } from "@/lib/server";

export const dynamic = "force-dynamic";

/**
 * Autopilot cua Sanh Automation (chi admin):
 *   { action: "retry", workflow, enabled, maxRetries? }   - tu chay lai job loi (1-3 lan, run trong 24h)
 *   { action: "schedule", workflow, runAt, repeat }       - hen gio chay (once | daily), runAt = epoch ms
 *   { action: "unschedule", id }                          - huy lich hen
 * Tra lai toan bo cai dat moi nhat.
 */
export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
  const notAdmin = await requireAdmin(request);
  if (notAdmin) return notAdmin;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }
  try {
    let extra = {};
    if (body?.action === "unschedule") {
      if (!/^[\w-]{8,64}$/.test(String(body.id || ""))) throw new AutopilotError("id không hợp lệ");
      extra = await cancelSchedule(body.id);
    } else {
      const automation = await findAutomationLive(String(body?.workflow || ""));
      if (!automation) throw new AutopilotError("Workflow không có trong repo", 404);
      if (body.action === "retry") {
        if (typeof body.enabled !== "boolean") throw new AutopilotError("Thiếu trường enabled");
        extra = await setRetry(automation.id, body.enabled, body.maxRetries);
      } else if (body.action === "schedule") {
        if (automation.dispatchable === false) throw new AutopilotError("Workflow không có workflow_dispatch – không hẹn giờ được");
        extra = await addSchedule(automation.id, body.runAt, body.repeat || "once");
      } else {
        throw new AutopilotError("action không hợp lệ");
      }
    }
    return NextResponse.json({ ok: true, ...extra, autopilot: await readAutopilot() });
  } catch (err) {
    const status = err instanceof AutopilotError ? err.status : 500;
    return NextResponse.json({ error: status === 500 ? "Lỗi lưu cài đặt tự động" : err.message }, { status });
  }
}
