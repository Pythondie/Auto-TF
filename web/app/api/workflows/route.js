import { NextResponse } from "next/server";
import { AUTOMATIONS } from "@/lib/automations";
import { githubError, summarizeRun } from "@/lib/github";
import { github, guardRead, isAuthenticated } from "@/lib/server";

export const dynamic = "force-dynamic";

// Lan chay gan nhat cua tung workflow (cho the + thanh tong quan)
export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  if (!isAuthenticated(request)) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const entries = await Promise.all(AUTOMATIONS.map(async (a) => {
    try {
      const res = await github(`/actions/workflows/${a.file}/runs?per_page=1`);
      if (!res.ok) return [a.id, { error: await githubError(res) }];
      const run = (await res.json()).workflow_runs?.[0];
      return [a.id, run ? summarizeRun(run) : null];
    } catch (err) {
      return [a.id, { error: err.message }];
    }
  }));
  return NextResponse.json({ runs: Object.fromEntries(entries), fetchedAt: new Date().toISOString() });
}
