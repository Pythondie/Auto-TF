import { NextResponse } from "next/server";
import { requireCron } from "@/lib/cron";
import { tick } from "@/lib/autopilot";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Nhip autopilot - goi tu automation.yml: moi gio (phut 05) KHI co lich hen dang cho (bien repo ATF_TICK=1)
 * va ngay sau khi 1 workflow ket thuc that bai (workflow_run). Chay lich den han + tu chay lai run loi.
 */
export async function POST(request) {
  const denied = requireCron(request);
  if (denied) return denied;
  try {
    const result = await tick({ notify: true });
    return NextResponse.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return NextResponse.json({ ok: false, error: err.message }, { status: err.status || 500, headers: { "Cache-Control": "no-store" } });
  }
}
