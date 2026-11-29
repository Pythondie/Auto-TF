// Phan loai trang thai workflow run cua GitHub Actions (dung chung server + client).

const ACTIVE_STATUSES = new Set(["queued", "in_progress", "waiting", "requested", "pending"]);
const FAILED_CONCLUSIONS = new Set(["failure", "timed_out", "startup_failure"]);

export function isActive(run) {
  return Boolean(run && !run.error && ACTIVE_STATUSES.has(run.status));
}

export function isQueued(run) {
  return isActive(run) && run.status !== "in_progress";
}

export function isFailed(run) {
  return Boolean(run && run.status === "completed" && FAILED_CONCLUSIONS.has(run.conclusion));
}

export function isSuccess(run) {
  return Boolean(run && run.status === "completed" && run.conclusion === "success");
}
