// "Autopilot" cho Sanh Automation: hen lich chay, tu chay lai khi that bai, chay hang loat. Chi server.
//
// Luu tren Turso (bang automation_settings / automation_schedules). Bo thuc thi = tick():
//   - GitHub Actions `automation.yml` goi /api/cron/tick moi 15 phut (phut 05/20/35/50 - repo public, khong con
//     phu thuoc bien ATF_TICK; bien van duoc dong bo de hien trang thai), ngay khi 1 workflow that bai (workflow_run)
//     va trong bao tri hang ngay;
//   - Sanh Automation (admin dang mo) cung "tick" nhe moi lan lam moi (toi da 1 lan / phut / instance).
import "server-only";
import crypto from "node:crypto";
import { db, dbConfigured } from "./db";
import { githubError, summarizeRun } from "./github";
import { GH_REF, github, sendTelegram } from "./server";
import { isActive, isFailed } from "./runs";
import { discoverAutomations } from "./workflow-catalog";

export const MAX_RETRIES = 3;
const RETRY_WINDOW_MS = 24 * 60 * 60_000; // chi tu chay lai run that bai trong 24h gan nhat
const DAY_MS = 24 * 60 * 60_000;
export const TICK_VARIABLE = "ATF_TICK";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS automation_settings (
    workflow TEXT PRIMARY KEY,
    auto_retry INTEGER NOT NULL DEFAULT 0,
    max_retries INTEGER NOT NULL DEFAULT 1,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS automation_schedules (
    id TEXT PRIMARY KEY,
    workflow TEXT NOT NULL,
    run_at INTEGER NOT NULL,
    repeat TEXT NOT NULL DEFAULT 'once',
    status TEXT NOT NULL DEFAULT 'pending',
    created_at INTEGER NOT NULL,
    last_run_at INTEGER,
    last_error TEXT NOT NULL DEFAULT ''
  )`,
  "CREATE INDEX IF NOT EXISTS idx_sched_due ON automation_schedules (status, run_at)",
  // Trang thai noi bo (vd. gia tri bien ATF_TICK da dat tren GitHub) - tranh goi API lap lai
  `CREATE TABLE IF NOT EXISTS automation_state (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
];
let schemaReady = null;

export class AutopilotError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

async function ensure() {
  if (!dbConfigured()) throw new AutopilotError("Cần Turso (TURSO_DATABASE_URL / TURSO_AUTH_TOKEN) để lưu lịch hẹn và cài đặt tự động", 503);
  schemaReady ??= db().batch(SCHEMA, "write").catch((err) => {
    schemaReady = null;
    throw err;
  });
  await schemaReady;
}

const rowsOf = (r) => r.rows.map((x) => ({ ...x }));

// ---------------------------------------------------------------------------- GitHub
/** Kich hoat workflow_dispatch. Tra { ok, run?, error? } (run = ID run vua tao neu GitHub tra ve). */
export async function dispatchWorkflow(automation) {
  if (automation.dispatchable === false) return { ok: false, error: "Workflow không có workflow_dispatch – không chạy tay được" };
  const res = await github(`/actions/workflows/${automation.file}/dispatches`, {
    method: "POST",
    body: JSON.stringify({ ref: GH_REF, return_run_details: true }),
  });
  if (res.status !== 200 && res.status !== 204) return { ok: false, error: await githubError(res) };
  let run = null;
  if (res.status === 200) {
    try {
      const data = await res.json();
      if (data.workflow_run_id) {
        run = { id: data.workflow_run_id, status: "queued", conclusion: null, event: "workflow_dispatch", createdAt: new Date().toISOString(), startedAt: null, url: data.html_url || null };
      }
    } catch { /* GitHub cu: 204 khong co body */ }
  }
  return { ok: true, run };
}

async function latestRun(file) {
  const res = await github(`/actions/workflows/${file}/runs?per_page=1`);
  if (!res.ok) throw new Error(await githubError(res));
  const run = (await res.json()).workflow_runs?.[0];
  return run ? summarizeRun(run) : null;
}

/**
 * Dat bien repo ATF_TICK ("1" = co lich cho -> nhip moi gio cua automation.yml chay; "0" = bo qua, 0 phut Actions).
 * Can GH_PAT co quyen "Variables: write" (fine-grained) / "repo" (classic). Khong co quyen -> tra loi, khong nem.
 */
async function syncTickVariable(value) {
  const rows = await db().execute({ sql: "SELECT value FROM automation_state WHERE key = ?", args: [TICK_VARIABLE] });
  if (rows.rows[0]?.value === value) return { ok: true, value, changed: false };
  let res = await github(`/actions/variables/${TICK_VARIABLE}`, { method: "PATCH", body: JSON.stringify({ name: TICK_VARIABLE, value }) });
  if (res.status === 404) res = await github("/actions/variables", { method: "POST", body: JSON.stringify({ name: TICK_VARIABLE, value }) });
  if (res.status !== 204 && res.status !== 201) {
    return { ok: false, value, error: `${await githubError(res)} – lịch hẹn vẫn chạy khi bảo trì hằng ngày / khi mở Sảnh` };
  }
  await db().execute({
    sql: "INSERT INTO automation_state (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
    args: [TICK_VARIABLE, value, Date.now()],
  });
  return { ok: true, value, changed: true };
}

// ---------------------------------------------------------------------------- doc / ghi cai dat
export async function readAutopilot() {
  await ensure();
  const [settings, schedules, state] = await db().batch([
    "SELECT workflow, auto_retry, max_retries, updated_at FROM automation_settings",
    "SELECT id, workflow, run_at, repeat, status, created_at, last_run_at, last_error FROM automation_schedules WHERE status = 'pending' OR last_run_at > " + (Date.now() - DAY_MS) + " ORDER BY run_at ASC LIMIT 100",
    "SELECT key, value, updated_at FROM automation_state",
  ], "read");
  return {
    settings: Object.fromEntries(rowsOf(settings).map((s) => [s.workflow, { autoRetry: Number(s.auto_retry) === 1, maxRetries: Number(s.max_retries) }])),
    schedules: rowsOf(schedules).map((s) => ({
      id: s.id, workflow: s.workflow, runAt: Number(s.run_at), repeat: s.repeat, status: s.status,
      lastRunAt: s.last_run_at ? Number(s.last_run_at) : null, lastError: s.last_error || "",
    })),
    state: Object.fromEntries(rowsOf(state).map((s) => [s.key, { value: s.value, at: Number(s.updated_at) }])),
  };
}

async function pendingCount() {
  const r = await db().execute("SELECT COUNT(*) AS n FROM automation_schedules WHERE status = 'pending'");
  return Number(r.rows[0]?.n || 0);
}

export async function setRetry(workflow, enabled, maxRetries = 1) {
  await ensure();
  const max = Math.min(MAX_RETRIES, Math.max(1, Math.trunc(Number(maxRetries) || 1)));
  await db().execute({
    sql: `INSERT INTO automation_settings (workflow, auto_retry, max_retries, updated_at) VALUES (?, ?, ?, ?)
          ON CONFLICT(workflow) DO UPDATE SET auto_retry = excluded.auto_retry, max_retries = excluded.max_retries, updated_at = excluded.updated_at`,
    args: [workflow, enabled ? 1 : 0, max, Date.now()],
  });
  return { autoRetry: Boolean(enabled), maxRetries: max };
}

export async function addSchedule(workflow, runAt, repeat = "once") {
  await ensure();
  const at = Math.trunc(Number(runAt));
  if (!Number.isFinite(at) || at < Date.now() - 60_000) throw new AutopilotError("Thời điểm hẹn phải ở tương lai");
  if (at > Date.now() + 90 * DAY_MS) throw new AutopilotError("Chỉ hẹn trước tối đa 90 ngày");
  if (!["once", "daily"].includes(repeat)) throw new AutopilotError("Kiểu lặp không hợp lệ");
  if ((await pendingCount()) >= 50) throw new AutopilotError("Tối đa 50 lịch hẹn đang chờ");
  const id = crypto.randomUUID();
  await db().execute({
    sql: "INSERT INTO automation_schedules (id, workflow, run_at, repeat, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)",
    args: [id, workflow, at, repeat, Date.now()],
  });
  const tick = await syncTickVariable("1").catch((err) => ({ ok: false, error: err.message }));
  return { id, tick };
}

export async function cancelSchedule(id) {
  await ensure();
  await db().execute({ sql: "UPDATE automation_schedules SET status = 'cancelled' WHERE id = ? AND status = 'pending'", args: [String(id)] });
  const tick = await syncTickVariable((await pendingCount()) ? "1" : "0").catch((err) => ({ ok: false, error: err.message }));
  return { ok: true, tick };
}

// ---------------------------------------------------------------------------- thuc thi
/** Chay hang loat: kich hoat lan luot (tranh dồn request GitHub), tra ket qua tung workflow. */
export async function runBatch(automations) {
  const results = [];
  for (const a of automations) {
    try {
      results.push({ id: a.id, name: a.name, ...(await dispatchWorkflow(a)) });
    } catch (err) {
      results.push({ id: a.id, name: a.name, ok: false, error: err.message });
    }
  }
  return results;
}

/**
 * @param {Map} byId danh muc workflow hien tai
 * @param {boolean} live danh muc doc THAT tu GitHub (khong phai danh sach du phong khi GitHub loi)
 */
async function runDueSchedules(byId, now, live = true) {
  const due = rowsOf(await db().execute({
    sql: "SELECT id, workflow, run_at, repeat FROM automation_schedules WHERE status = 'pending' AND run_at <= ? ORDER BY run_at ASC LIMIT 20",
    args: [now],
  }));
  const results = [];
  for (const s of due) {
    const automation = byId.get(s.workflow);
    // Workflow da bi xoa khoi repo (biet chac nho danh muc doc that tu GitHub) -> huy lich, ke ca lich lap hang ngay:
    // tranh lich "pending" vinh vien bao loi moi ngay va giu bien ATF_TICK=1 (ton phut Actions moi gio).
    const removed = !automation && live;
    const r = automation ? await dispatchWorkflow(automation).catch((err) => ({ ok: false, error: err.message }))
      : { ok: false, error: removed ? "Workflow đã bị xoá khỏi repo – lịch hẹn đã huỷ" : "Không đọc được danh sách workflow" };
    let next = null;
    if (s.repeat === "daily" && !removed) {
      next = Number(s.run_at);
      while (next <= now) next += DAY_MS; // bo qua cac lan da lo (vd. may chu tick tre) -> lan ke tiep trong tuong lai
    }
    await db().execute({
      sql: "UPDATE automation_schedules SET status = ?, run_at = ?, last_run_at = ?, last_error = ? WHERE id = ?",
      args: [next ? "pending" : r.ok ? "done" : "failed", next ?? Number(s.run_at), now, r.ok ? "" : String(r.error || "").slice(0, 300), s.id],
    });
    results.push({ id: s.id, workflow: s.workflow, name: automation?.name || s.workflow, ok: r.ok, error: r.error || null, next });
  }
  return results;
}

async function autoRetry(byId, settings, now) {
  const results = [];
  for (const [workflow, cfg] of Object.entries(settings)) {
    if (!cfg.autoRetry) continue;
    const automation = byId.get(workflow);
    if (!automation) continue;
    try {
      const run = await latestRun(automation.file);
      if (!run || !isFailed(run) || isActive(run)) continue;
      if (now - Date.parse(run.updatedAt) > RETRY_WINDOW_MS) continue;
      if ((run.attempt || 1) > cfg.maxRetries) continue; // attempt 1 = lan dau; da chay lai du so lan
      const res = await github(`/actions/runs/${run.id}/rerun-failed-jobs`, { method: "POST" });
      const ok = res.status === 201 || res.status === 204;
      results.push({ workflow, name: automation.name, runId: run.id, number: run.number, attempt: (run.attempt || 1) + 1, ok, error: ok ? null : await githubError(res) });
    } catch (err) {
      results.push({ workflow, name: automation.name, ok: false, error: err.message });
    }
  }
  return results;
}

let lastLazyTick = 0;

/**
 * 1 nhip: chay lich den han + tu chay lai run that bai (theo cai dat) + dong bo bien ATF_TICK.
 * lazy=true (goi tu Sanh Automation khi admin lam moi): toi da 1 lan / phut / instance, khong bao Telegram.
 */
export async function tick({ lazy = false, notify = true } = {}) {
  const now = Date.now();
  if (lazy) {
    if (now - lastLazyTick < 60_000 || !dbConfigured()) return null;
    lastLazyTick = now;
  }
  await ensure();
  const { automations, fallback } = await discoverAutomations();
  const byId = new Map(automations.map((a) => [a.id, a]));
  const { settings } = await readAutopilot();
  const schedules = await runDueSchedules(byId, now, !fallback);
  const retries = await autoRetry(byId, settings, now);
  const tickVar = await syncTickVariable((await pendingCount()) ? "1" : "0").catch((err) => ({ ok: false, error: err.message }));

  const lines = [
    ...schedules.map((s) => `${s.ok ? "⏰" : "⚠️"} Lịch hẹn: ${s.name}${s.ok ? " đã kích hoạt" : ` lỗi – ${s.error}`}${s.next ? " (lặp hằng ngày)" : ""}`),
    ...retries.map((r) => `${r.ok ? "🔁" : "⚠️"} Tự chạy lại ${r.name}${r.number ? ` run #${r.number}` : ""}${r.ok ? ` (lần ${r.attempt})` : ` lỗi – ${r.error}`}`),
  ];
  if (notify && lines.length) {
    try {
      await sendTelegram(`🤖 Autopilot Website của Trọng Đại\n${lines.join("\n")}`);
    } catch { /* thong bao la phu */ }
  }
  return { at: new Date(now).toISOString(), schedules, retries, tickVar };
}
