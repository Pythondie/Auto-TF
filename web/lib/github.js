// Truy van GitHub Actions phia server (dung GH_PAT). KHONG import tu client component.
import "server-only";
import { GH_REPO, github } from "./server";
import { isActive, isFailed } from "./runs";

export const workflowPath = (file) => `.github/workflows/${file}`;
export const workflowUrl = (file) => `https://github.com/${GH_REPO}/actions/workflows/${file}`;

/** Chi tra ve truong can thiet cho giao dien (khong lo du lieu thua). */
export function summarizeRun(run) {
  return {
    id: run.id,
    number: run.run_number,
    attempt: run.run_attempt,
    status: run.status,
    conclusion: run.conclusion,
    event: run.event,
    title: run.display_title || run.name || "",
    branch: run.head_branch || "",
    sha: (run.head_sha || "").slice(0, 7),
    actor: run.triggering_actor?.login || run.actor?.login || "",
    createdAt: run.created_at,
    startedAt: run.run_started_at || run.created_at,
    updatedAt: run.updated_at,
    url: run.html_url,
  };
}

export async function githubError(res) {
  let detail = "";
  try {
    detail = (await res.json()).message || "";
  } catch { /* bo qua */ }
  const hint = res.status === 401 || res.status === 403 || res.status === 404
    ? " (kiểm tra quyền GH_PAT: Actions read/write)" : "";
  return `GitHub HTTP ${res.status}${detail ? `: ${detail}` : ""}${hint}`;
}

/**
 * Doc cac job cua 1 run de tim buoc bi loi (run that bai) hoac buoc dang chay (run dang chay).
 */
export async function jobInsights(runId) {
  const res = await github(`/actions/runs/${runId}/jobs?per_page=50`);
  if (!res.ok) return { failedSteps: [], currentStep: null };
  const { jobs = [] } = await res.json();

  const failedSteps = [];
  let currentStep = null;
  for (const job of jobs) {
    if (["failure", "timed_out", "startup_failure"].includes(job.conclusion)) {
      const bad = (job.steps || []).filter((s) => ["failure", "timed_out"].includes(s.conclusion));
      if (bad.length === 0) failedSteps.push({ job: job.name, step: null, url: job.html_url });
      for (const s of bad) failedSteps.push({ job: job.name, step: s.name, url: job.html_url });
    }
    if (!currentStep && job.status === "in_progress") {
      const step = (job.steps || []).find((s) => s.status === "in_progress");
      currentStep = { job: job.name, step: step?.name || null };
    }
  }
  return { failedSteps: failedSteps.slice(0, 6), currentStep };
}

/** Lich su N lan chay gan nhat (+ buoc loi / buoc dang chay). */
export async function recentRuns(file, limit = 5) {
  const res = await github(`/actions/workflows/${file}/runs?per_page=${limit}`);
  if (!res.ok) throw new Error(await githubError(res));
  const data = await res.json();
  const runs = (data.workflow_runs || []).map(summarizeRun);
  await Promise.all(
    runs.map(async (r) => {
      if (isFailed(r) || isActive(r)) Object.assign(r, await jobInsights(r.id));
    }),
  );
  return runs;
}
