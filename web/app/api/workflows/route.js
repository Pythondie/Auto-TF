import { NextResponse } from "next/server";
import { AUTOMATIONS } from "@/lib/automations";
import { githubError, successStats, summarizeRun, workflowPath, workflowStates } from "@/lib/github";
import { etagStats, github, guardRead, requireAdmin } from "@/lib/server";

export const dynamic = "force-dynamic";

// Lan chay gan nhat + trang thai bat/tat cua tung workflow, kem ty le thanh cong gan day
export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  // Chi admin (cookie phien sau OTP Telegram) - kiem tra o server, khong tin giao dien
  const notAdmin = requireAdmin(request);
  if (notAdmin) return notAdmin;

  const latest = Promise.all(AUTOMATIONS.map(async (a) => {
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
  const stats = successStats(AUTOMATIONS.map((a) => a.file)).catch(() => null);

  const [entries, statesByPath, summary] = await Promise.all([latest, states, stats]);
  return NextResponse.json({
    runs: Object.fromEntries(entries),
    states: Object.fromEntries(AUTOMATIONS.map((a) => [a.id, statesByPath[workflowPath(a.file)] || null])),
    stats: summary,
    // So lan GitHub tra 304 (khong tru rate limit) tren instance nay
    etag: { ...etagStats },
    fetchedAt: new Date().toISOString(),
  });
}
