import { NextResponse } from "next/server";
import { guardMutation } from "@/lib/server";
import { aggregate } from "@/lib/metrics";
import { recordCounts } from "@/lib/metrics-db";
import { metricsStore, selfHost } from "@/lib/metrics-server";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Nhan lo su kien do luong tu trinh duyet: POST { e: [{ n, d?, ref?, utm? }] } (toi da 20 / lo).
 * Chi cong bo dem gop theo ngay (lib/metrics) - khong luu IP / cookie / URL day du. Su kien sai dinh dang bi bo qua.
 * Luon tra 204 (ke ca khi DB loi) -> do luong khong bao gio lam hong trai nghiem.
 */
export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  const counts = aggregate(body?.e, { self: selfHost(request) });
  if (counts.size) {
    try {
      const { exec } = await metricsStore();
      await recordCounts(exec, counts);
    } catch (err) {
      console.error(`[metrics] ghi loi - ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return new NextResponse(null, { status: 204, headers: NO_STORE });
}
