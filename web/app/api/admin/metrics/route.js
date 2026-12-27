import { NextResponse } from "next/server";
import { guardRead, requireAdmin } from "@/lib/server";
import { metricsReport, utilityTable } from "@/lib/metrics-db";
import { metricsStore } from "@/lib/metrics-server";
import { waitlistStats } from "@/lib/waitlist-db";

export const dynamic = "force-dynamic";

/** Bao cao do luong (CHI admin): GET ?days=30 -> tong luot vao, tien ich, CTA, nguon truy cap, waitlist. */
export async function GET(request) {
  const denied = guardRead(request) || await requireAdmin(request);
  if (denied) return denied;
  const days = Number(new URL(request.url).searchParams.get("days")) || 30;
  try {
    const { exec, durable } = await metricsStore();
    const [report, waitlist] = await Promise.all([metricsReport(exec, days), waitlistStats(exec)]);
    return NextResponse.json({ durable, ...report, utilities: utilityTable(report), waitlist }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return NextResponse.json({ error: `Chưa đọc được số liệu: ${err instanceof Error ? err.message : String(err)}` }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
