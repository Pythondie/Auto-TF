import { NextResponse } from "next/server";
import { guardRead, requireAdmin } from "@/lib/server";
import { healthReport } from "@/lib/health";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

/**
 * Trang thai he thong (CHI admin): ket noi Turso (do tre, so ban ghi, ma loi + goi y sua),
 * GitHub (quyen repo, rate limit), bot Telegram (getMe - khong gui tin), thong tin runtime Vercel.
 */
export async function GET(request) {
  const denied = guardRead(request) || await requireAdmin(request);
  if (denied) return denied;
  return NextResponse.json(await healthReport(), { headers: { "Cache-Control": "no-store" } });
}
