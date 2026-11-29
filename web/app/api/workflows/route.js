import { NextResponse } from "next/server";
import { AUTOMATIONS } from "@/lib/automations";
import { github, guardRead, isAuthenticated } from "@/lib/server";

export const dynamic = "force-dynamic";

// Trang thai lan chay gan nhat cua tung workflow
export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  if (!isAuthenticated(request)) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  const entries = await Promise.all(AUTOMATIONS.map(async (a) => {
    try {
      const res = await github(`/actions/workflows/${a.file}/runs?per_page=1`);
      if (!res.ok) return [a.id, { error: `GitHub HTTP ${res.status}` }];
      const run = (await res.json()).workflow_runs?.[0];
      if (!run) return [a.id, null];
      return [a.id, {
        status: run.status, conclusion: run.conclusion, event: run.event,
        createdAt: run.created_at, url: run.html_url,
      }];
    } catch (err) {
      return [a.id, { error: err.message }];
    }
  }));
  return NextResponse.json({ runs: Object.fromEntries(entries) });
}
