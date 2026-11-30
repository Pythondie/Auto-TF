import { NextResponse } from "next/server";
import { requireCron } from "@/lib/cron";
import { runMaintenance } from "@/lib/maintenance";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // kiem tra toi da 150 luong (8 song song, timeout 4 giay / luong)

/**
 * Bao tri hang ngay - goi tu .github/workflows/automation.yml (cron 00:00 UTC = 07:00 gio VN):
 *   curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://.../api/cron/maintenance
 * Xoa OTP het han -> kiem tra suc khoe luong mo (tu chuyen nguon du phong) -> autopilot (lich hen + tu chay lai)
 * -> bao cao Telegram admin. ?notify=0: chay khong gui Telegram (kiem thu).
 */
export async function POST(request) {
  const denied = requireCron(request);
  if (denied) return denied;
  const notify = new URL(request.url).searchParams.get("notify") !== "0";
  const report = await runMaintenance({ notify });
  return NextResponse.json({ ok: true, ...report }, { headers: { "Cache-Control": "no-store" } });
}

// GET khong lam gi (tranh bot / prefetch vo tinh kich hoat) - chi bao cach dung.
export function GET(request) {
  const denied = requireCron(request);
  if (denied) return denied;
  return NextResponse.json({ ok: true, usage: "POST de chạy bảo trì" }, { headers: { "Cache-Control": "no-store" } });
}
