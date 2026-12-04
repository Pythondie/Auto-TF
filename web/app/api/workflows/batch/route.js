import { NextResponse } from "next/server";
import { discoverAutomations } from "@/lib/workflow-catalog";
import { runBatch } from "@/lib/autopilot";
import { invalidate } from "@/lib/github";
import { clientIp, guardMutation, requireAdmin, sendTelegram } from "@/lib/server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Chay HANG LOAT: POST { ids: string[] } (toi da 10) - kich hoat lan luot tung workflow, tra ket qua rieng. */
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
  const ids = Array.isArray(body?.ids) ? [...new Set(body.ids.map(String))] : [];
  if (!ids.length || ids.length > 10) return NextResponse.json({ error: "Chọn 1–10 workflow" }, { status: 400 });

  const { automations } = await discoverAutomations();
  const picked = ids.map((id) => automations.find((a) => a.id === id)).filter(Boolean);
  if (picked.length !== ids.length) return NextResponse.json({ error: "Có workflow không còn trong repo" }, { status: 404 });

  const results = await runBatch(picked);
  invalidate("success-stats");
  const ok = results.filter((r) => r.ok);
  try {
    await sendTelegram(`⏩ Chạy hàng loạt ${ok.length}/${results.length} workflow từ website (IP: ${clientIp(request)}): ${ok.map((r) => r.name).join(", ") || "—"}`);
  } catch { /* bo qua */ }
  return NextResponse.json({ ok: ok.length === results.length, results });
}
