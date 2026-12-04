import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { githubError, successStats, summarizeRun, workflowPath, workflowStates } from "@/lib/github";
import { etagStats, github, guardRead, requireAdmin } from "@/lib/server";
import { discoverAutomations } from "@/lib/workflow-catalog";
import { readAutopilot, tick } from "@/lib/autopilot";
import { dbConfigured } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Sanh Automation: MOI workflow trong repo (tu kham pha, khong hardcode) + lan chay gan nhat + trang thai bat/tat
 * + ty le thanh cong + cai dat autopilot (lich hen, tu chay lai).
 * ETag: trinh duyet gui If-None-Match -> du lieu khong doi tra 304 rong (khong tai lai JSON, giao dien khong ve lai).
 */
export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  // Chi admin (cookie phien sau OTP Telegram) - kiem tra o server, khong tin giao dien
  const notAdmin = await requireAdmin(request);
  if (notAdmin) return notAdmin;

  // Admin dang mo Sanh -> nhip autopilot nhe (toi da 1 lan / phut / instance): lich den han chay ngay ca khi
  // nhip GitHub Actions bi tre. Loi o day khong duoc chan viec hien thi.
  await tick({ lazy: true }).catch(() => null);

  const { automations, fallback, error: catalogError } = await discoverAutomations();
  const latest = Promise.all(automations.map(async (a) => {
    try {
      const res = await github(`/actions/workflows/${a.file}/runs?per_page=1`);
      if (!res.ok) return [a.id, { error: await githubError(res) }];
      const run = (await res.json()).workflow_runs?.[0];
      return [a.id, run ? summarizeRun(run) : null];
    } catch (err) {
      return [a.id, { error: err.message }];
    }
  }));
  const states = workflowStates().catch(() => ({}));
  const stats = successStats(automations.map((a) => a.file)).catch(() => null);
  const autopilot = dbConfigured() ? readAutopilot().catch((err) => ({ error: err.message })) : Promise.resolve({ error: "Chưa cấu hình Turso" });

  const [entries, statesByPath, summary, pilot] = await Promise.all([latest, states, stats, autopilot]);
  const payload = {
    automations,
    catalog: { fallback, error: catalogError },
    runs: Object.fromEntries(entries),
    states: Object.fromEntries(automations.map((a) => [a.id, statesByPath[workflowPath(a.file)] || null])),
    stats: summary,
    autopilot: pilot,
  };
  // ETag theo NOI DUNG (khong gom thoi diem / bo dem) -> on dinh khi khong co gi thay doi
  const etag = `W/"${crypto.createHash("sha1").update(JSON.stringify(payload)).digest("base64url").slice(0, 27)}"`;
  const headers = { ETag: etag, "Cache-Control": "private, no-cache" };
  if ((request.headers.get("if-none-match") || "").split(/\s*,\s*/).includes(etag)) {
    return new NextResponse(null, { status: 304, headers });
  }
  return NextResponse.json({
    ...payload,
    // So lan GitHub tra 304 (khong tru rate limit) tren instance nay
    etag: { ...etagStats },
    fetchedAt: new Date().toISOString(),
  }, { headers });
}
