// InstaBox (https://instabox.sh) - may ao Linux (Firecracker microVM) cho admin chay thu nghiem.
// CHI phia server: khoa API (INSTABOX_API_KEY) khong bao gio roi khoi ham serverless; trinh duyet chi goi
// /api/instabox (cookie admin HttpOnly + CSRF). Moi request ra InstaBox deu co timeout ro rang (AbortSignal).
//
// Tai lieu: https://instabox.sh/llms.txt · API: https://instabox.sh/docs/api-reference/introduction.md
//  - Xac thuc: header X-API-Key. Thao tac vong doi (create/start/stop/suspend/delete) can Idempotency-Key.
//  - Xoa may can X-Confirm-Delete = ID may. Loi: { error: { code, message, retryable, retryAfterSeconds, reason } }.
//  - Han ngach luot tao may (start quota): GET /v1/usage -> cost.starts.windows [{ window, included, used, max, freesAt }];
//    goi Free: 3/phut, 50/gio (cua so truot), 100/ngay (lich UTC, reset 00:00 UTC); 1 may (ke ca may dang dung), 5 snapshot.
import "server-only";
import crypto from "node:crypto";

export const DEFAULT_API = "https://api.instabox.sh";
export const DEFAULT_TEMPLATE = "agent-browser";
/** Template goi Free duoc tao (ci chi danh cho job GitHub Actions -> bo). */
export const TEMPLATES = ["agent-browser", "android", "omarchy"];
export const READ_TIMEOUT_MS = 8000;
export const WRITE_TIMEOUT_MS = 15000;
export const EXEC_MAX_SECONDS = 40; // + 10s du phong < maxDuration 60s cua route
export const WARN_RATIO = 0.8;

/** Luot tao may theo goi (bang Limits cua InstaBox) - dung khi API chua tra cost.starts. */
export const PLAN_STARTS = {
  free: { minute: 3, hour: 50, day: 100 },
  pro: { minute: 30, hour: 200, day: 500 },
  builder: { minute: 50, hour: 700, day: 2500 },
  team: { minute: 100, hour: 1200, day: 6000 },
};

// ---------------------------------------------------------------------------- cau hinh
function apiKey() {
  return String(process.env.INSTABOX_API_KEY || "").replace(/^Bearer\s+/i, "").trim();
}

/** Base URL (chi https, khong path) - tranh bi tro sang may chu khac lam lo khoa. */
export function apiBase() {
  const raw = String(process.env.INSTABOX_API_URL || "").trim();
  if (!raw) return DEFAULT_API;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.username || u.password) return DEFAULT_API;
    return u.origin;
  } catch {
    return DEFAULT_API;
  }
}

export function instaboxConfigured() {
  return apiKey().length > 0;
}

export function defaultTemplate() {
  const t = String(process.env.INSTABOX_TEMPLATE || "").trim();
  return TEMPLATES.includes(t) ? t : DEFAULT_TEMPLATE;
}

// ---------------------------------------------------------------------------- loi
export class InstaBoxError extends Error {
  constructor(message, { status = 0, code = "unknown", reason, retryable = false, retryAfter, hint } = {}) {
    super(message);
    this.name = "InstaBoxError";
    this.status = status;
    this.code = code;
    this.reason = reason;
    this.retryable = retryable;
    this.retryAfter = retryAfter;
    this.hint = hint;
  }
}

const REASON_VI = {
  starts_per_minute: "đã dùng hết lượt tạo máy trong phút này",
  starts_per_hour: "đã dùng hết lượt tạo máy trong 60 phút qua",
  starts_per_day: "đã dùng hết lượt tạo máy hôm nay (reset 00:00 UTC = 07:00 giờ VN)",
  creates_per_day: "đã chạm giới hạn tạo máy trong ngày (UTC)",
};

/** Thong bao tieng Viet gon cho admin (khong lo khoa / request id). */
export function describeError(err) {
  if (!(err instanceof InstaBoxError)) return String(err?.message || err || "Lỗi không xác định").slice(0, 200);
  const wait = err.retryAfter ? ` – thử lại sau ${formatWait(err.retryAfter)}` : "";
  switch (err.code) {
    case "not_configured": return "Chưa cấu hình INSTABOX_API_KEY trên server";
    case "timeout": return `InstaBox không phản hồi (quá ${Math.round((err.timeoutMs || 0) / 1000)} giây)`;
    case "network": return "Mất kết nối tới InstaBox";
    case "missing_key": case "malformed_key": case "invalid_key": return "API key InstaBox sai – kiểm tra INSTABOX_API_KEY";
    case "expired_key": return "API key InstaBox đã hết hạn – tạo key mới";
    case "revoked_key": return "API key InstaBox đã bị thu hồi – tạo key mới";
    case "missing_scope": return "API key thiếu quyền (cần machines:write, machines:delete, images:read)";
    case "rate_limited": return `Vượt hạn ngạch: ${REASON_VI[err.reason] || "quá nhiều lượt khởi động"}${wait}`;
    case "quota_exceeded": return `Vượt giới hạn gói: ${err.message}${wait}`;
    case "machine_not_running": return "Máy đang dừng / tạm dừng – bấm Khởi động trước";
    case "operation_conflict": return "Máy đang bận một thao tác khác – đợi vài giây";
    case "no_capacity": return `InstaBox đang hết chỗ${wait || " – thử lại sau ít phút"}`;
    case "template_not_allowed": return "Gói Free chỉ tạo từ agent-browser / android / omarchy hoặc snapshot";
    case "machine_cooldown": return `Máy đang nghỉ sau khi chạy quá thời gian tối đa${wait}`;
    case "not_found": return "Không tìm thấy máy / snapshot (có thể đã bị xóa)";
    case "host_unavailable": return "Máy chủ chứa sandbox tạm thời không liên lạc được";
    case "credit_exhausted": case "spend_limit_reached": return "Hết hạn mức chi tiêu InstaBox";
    default: return `InstaBox ${err.status || ""} ${err.code}: ${String(err.message || "").slice(0, 160)}`.replace(/\s+/g, " ").trim();
  }
}

function formatWait(sec) {
  const s = Math.max(1, Math.round(Number(sec) || 0));
  if (s < 90) return `${s} giây`;
  if (s < 5400) return `${Math.round(s / 60)} phút`;
  return `${Math.floor(s / 3600)} giờ ${Math.round((s % 3600) / 60)} phút`;
}

// ---------------------------------------------------------------------------- HTTP
/**
 * Goi API InstaBox. Tra JSON (hoac null voi 204). Nem InstaBoxError (ma loi cua InstaBox, "timeout", "network").
 * Khong tu thu lai: thao tac ghi co Idempotency-Key moi lan, admin bam lai neu can.
 */
export async function ib(path, { method = "GET", body, timeoutMs = READ_TIMEOUT_MS, headers = {}, idempotent } = {}) {
  const key = apiKey();
  if (!key) throw new InstaBoxError("INSTABOX_API_KEY chưa đặt", { code: "not_configured" });
  const write = method !== "GET";
  const h = { "X-API-Key": key, Accept: "application/json", "User-Agent": "TocVinhuni-Admin/1.0", ...headers };
  if (idempotent ?? write) h["Idempotency-Key"] = crypto.randomUUID();
  if (body !== undefined) h["Content-Type"] = "application/json";
  let res;
  try {
    res = await fetch(`${apiBase()}${path}`, {
      method, headers: h, body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const timeout = err?.name === "TimeoutError" || err?.name === "AbortError";
    const e = new InstaBoxError(timeout ? "timeout" : String(err?.message || "network"), { code: timeout ? "timeout" : "network", retryable: true });
    e.timeoutMs = timeoutMs;
    throw e;
  }
  if (res.status === 204) return null;
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch { /* khong phai JSON */ }
  if (!res.ok) {
    const e = data?.error || {};
    const retryAfter = Number(e.retryAfterSeconds || res.headers.get("retry-after")) || undefined;
    throw new InstaBoxError(String(e.message || `HTTP ${res.status}`), {
      status: res.status, code: String(e.code || `http_${res.status}`), reason: e.reason, retryable: Boolean(e.retryable), retryAfter, hint: e.hint,
    });
  }
  return data;
}

// ---------------------------------------------------------------------------- hinh dang du lieu gon cho client
export function slimMachine(m) {
  if (!m || typeof m !== "object") return null;
  return {
    id: String(m.id || ""),
    name: String(m.name || m.id || ""),
    state: String(m.state || "unknown"),
    desiredState: m.desiredState || null,
    ready: Boolean(m.runtime?.ready),
    template: m.template?.id || null,
    snapshot: m.snapshot?.id || null,
    vcpus: m.spec?.vcpus ?? null,
    memMiB: m.spec?.memMiB ?? null,
    diskGiB: m.spec?.persistentDiskGiB ?? m.storage?.sizeGiB ?? null,
    operationId: m.operationId || null,
    autoSuspendedAt: m.autoSuspendedAt || null,
    lastError: m.lastError ? { code: m.lastError.code, message: String(m.lastError.message || "").slice(0, 160) } : null,
    oomKills: m.oomKills || 0,
    ours: m.metadata?.app === "tocvinhuni",
    createdAt: m.createdAt || null,
    updatedAt: m.updatedAt || null,
  };
}

export function slimSnapshot(s) {
  return {
    id: String(s.id || ""),
    name: String(s.name || s.id || ""),
    status: s.status || "ready",
    template: s.template?.id || null,
    sourceMachineId: s.sourceMachineId || null,
    bytes: Number(s.exclusiveBytes ?? s.dataSizeBytes ?? 0) || 0,
    createdAt: s.createdAt || null,
  };
}

export function slimOperation(op) {
  if (!op) return null;
  return {
    id: String(op.id || ""), machineId: op.machineId || null, type: op.type || null, state: op.state || null, phase: op.phase || null,
    error: op.error ? { code: op.error.code, message: String(op.error.message || "").slice(0, 160), retryAfter: op.error.retryAfterSeconds } : null,
  };
}

// ---------------------------------------------------------------------------- han ngach
/** Moc reset ngay UTC tiep theo (00:00 UTC). */
export function nextUtcMidnight(now = Date.now()) {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
}

function level(used, max) {
  if (!max) return "ok";
  if (used >= max) return "full";
  return used / max >= WARN_RATIO ? "warn" : "ok";
}

/**
 * Han ngach luot tao may + suc chua may / snapshot.
 *  - source "api": tu GET /v1/usage (cost.starts.windows) - chinh xac.
 *  - source "estimate": API chua tra (quota dang "preview" voi goi do) -> uoc tinh theo bang goi + may con ton tai
 *    tao trong cua so (may da xoa khong dem duoc -> la so TOI THIEU).
 */
export function computeQuota(usage, machines = [], now = Date.now()) {
  const tier = String(usage?.org?.tier || usage?.tier || "free").toLowerCase();
  const reset = nextUtcMidnight(now);
  const api = Array.isArray(usage?.cost?.starts?.windows) ? usage.cost.starts.windows : null;
  const order = ["minute", "hour", "day"];
  let windows;
  if (api && api.length) {
    windows = order.map((w) => api.find((x) => x?.window === w)).filter(Boolean).map((x) => {
      const max = Number.isFinite(x.max) ? x.max : (x.charge ? null : x.included);
      return {
        window: x.window, used: Number(x.used) || 0, included: Number(x.included) || 0, max,
        charge: Boolean(x.charge),
        freesAt: x.freesAt || (x.window === "day" ? new Date(reset).toISOString() : null),
      };
    });
  } else {
    const plan = PLAN_STARTS[tier] || PLAN_STARTS.free;
    const created = machines.map((m) => Date.parse(m.createdAt || "")).filter(Number.isFinite);
    const dayStart = reset - 86_400_000;
    const count = { minute: created.filter((t) => t > now - 60_000).length, hour: created.filter((t) => t > now - 3_600_000).length, day: created.filter((t) => t >= dayStart).length };
    windows = order.map((w) => ({ window: w, used: count[w], included: plan[w], max: plan[w], charge: false, freesAt: w === "day" ? new Date(reset).toISOString() : null }));
  }
  for (const w of windows) {
    w.level = level(w.used, w.max);
    w.remaining = w.max == null ? null : Math.max(0, w.max - w.used);
  }
  const limits = usage?.limits || {};
  const machineCount = Number.isFinite(usage?.machines) ? usage.machines : machines.length;
  const snapshotCount = Number(usage?.snapshots ?? usage?.images ?? 0) || 0;
  const slots = {
    machines: { used: machineCount, max: Number(limits.maxMachines) || (tier === "free" ? 1 : null) },
    snapshots: { used: snapshotCount, max: Number(limits.maxSnapshots ?? limits.maxImages) || (tier === "free" ? 5 : null) },
  };
  for (const s of Object.values(slots)) s.level = level(s.used, s.max);
  return {
    source: api ? "api" : "estimate",
    enforced: usage?.cost?.starts?.enforced ?? null,
    tier,
    windows,
    slots,
    resetAt: new Date(reset).toISOString(),
    nextStartUSD: usage?.cost?.starts?.nextStartUSD ?? null,
    month: usage?.cost ? { costUSD: usage.cost.costUSD ?? 0, freeSandboxHours: usage.cost.freeSandboxHours ?? 0 } : null,
  };
}

const WINDOW_VI = { minute: "phút này", hour: "60 phút qua", day: "hôm nay (UTC)" };

/** Co duoc tao may moi? { blocked?: string, warnings: string[] } */
export function createGate(quota) {
  const warnings = [];
  if (!quota) return { warnings: ["Không đọc được hạn ngạch – vẫn có thể thử tạo"] };
  const m = quota.slots?.machines;
  if (m?.max && m.used >= m.max) {
    return { blocked: `Đã đủ ${m.used}/${m.max} máy của gói ${quota.tier} (máy đã dừng vẫn tính) – xóa máy cũ trước khi tạo mới`, warnings };
  }
  for (const w of quota.windows || []) {
    if (w.max != null && w.used >= w.max && !w.charge) {
      return { blocked: `Hết lượt tạo máy ${WINDOW_VI[w.window]} (${w.used}/${w.max})${w.window === "day" ? " – reset lúc 00:00 UTC (07:00 giờ VN)" : ""}`, warnings };
    }
    if (w.level === "warn") warnings.push(`Sắp chạm giới hạn ${WINDOW_VI[w.window]}: ${w.used}/${w.max} lượt`);
  }
  if (m?.max && m.used + 1 >= m.max) warnings.push(`Tạo xong sẽ dùng hết ${m.max}/${m.max} máy của gói – nhớ Dọn dẹp khi xong việc`);
  if (quota.source === "estimate") warnings.push("Hạn ngạch đang là ước tính theo gói (InstaBox chưa trả số liệu lượt tạo)");
  return { warnings };
}

// ---------------------------------------------------------------------------- doc trang thai
const settle = async (fn) => {
  try {
    return { value: await fn() };
  } catch (err) {
    return { error: describeError(err), code: err?.code };
  }
};

/** Trang thai tong hop cho bang admin. Khong nem loi: tung phan co the loi rieng. */
export async function instaboxStatus(now = Date.now()) {
  if (!instaboxConfigured()) return { configured: false };
  const t0 = Date.now();
  const [usage, machines, snapshots] = await Promise.all([
    settle(() => ib("/v1/usage")),
    settle(() => ib("/v1/machines?limit=50")),
    settle(() => ib("/v1/snapshots")),
  ]);
  const latencyMs = Date.now() - t0;
  const list = (machines.value?.machines || []).map(slimMachine).filter(Boolean);
  // Endpoint cong khai (cong HTTP da publish) cua toi da 5 may dang chay
  await Promise.all(list.filter((m) => m.state === "running").slice(0, 5).map(async (m) => {
    const r = await settle(() => ib(`/v1/machines/${encodeURIComponent(m.id)}/ports`, { timeoutMs: 5000 }));
    m.ports = (r.value?.ports || []).slice(0, 16).map((x) => ({ port: x.port, name: x.name || `Port ${x.port}`, url: /^https:\/\//.test(x.url || "") ? x.url : null, access: x.access || "public" }));
  }));
  const errors = Object.fromEntries(Object.entries({ usage, machines, snapshots }).filter(([, r]) => r.error).map(([k, r]) => [k, r.error]));
  const authFail = [usage, machines].some((r) => /_key$|missing_scope/.test(r.code || ""));
  const connected = !usage.error || !machines.error;
  return {
    configured: true,
    connected,
    authFail,
    latencyMs,
    checkedAt: new Date(now).toISOString(),
    org: usage.value?.org ? { name: usage.value.org.name || null, tier: usage.value.org.tier || null } : null,
    quota: usage.error && machines.error ? null : computeQuota(usage.value || {}, machines.value?.machines || [], now),
    machines: list,
    snapshots: (snapshots.value?.snapshots || []).map(slimSnapshot),
    templates: TEMPLATES,
    defaultTemplate: defaultTemplate(),
    errors,
  };
}

// ---------------------------------------------------------------------------- thao tac
const NAME_RE = /^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$/;
const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
export const validId = (id) => ID_RE.test(String(id || ""));

export function cleanName(name) {
  const n = String(name || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d")
    .replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return NAME_RE.test(n) ? n : `tvn-${Date.now().toString(36)}`;
}

/** Tao sandbox (failFast: het cho -> tu choi ngay, khong treo). Tra { operation, machineId }. */
export async function createSandbox({ name, template, snapshotId } = {}) {
  const body = { name: cleanName(name), failFast: true, metadata: { app: "tocvinhuni", by: "admin" } };
  if (snapshotId) {
    if (!validId(snapshotId)) throw new InstaBoxError("snapshot không hợp lệ", { code: "bad_request", status: 400 });
    body.snapshotId = snapshotId;
  } else {
    body.templateId = TEMPLATES.includes(template) ? template : defaultTemplate();
  }
  const op = await ib("/v1/machines", { method: "POST", body, timeoutMs: WRITE_TIMEOUT_MS });
  return { operation: slimOperation(op), machineId: op?.machineId || null, name: body.name };
}

export const ACTIONS = ["start", "stop", "suspend", "resume", "delete"];

/** start / stop / suspend (tam dung, giu tien trinh) / resume / delete (don dep han, giai phong slot). */
export async function machineAction(id, action) {
  if (!validId(id)) throw new InstaBoxError("ID máy không hợp lệ", { code: "bad_request", status: 400 });
  if (!ACTIONS.includes(action)) throw new InstaBoxError("Thao tác không hợp lệ", { code: "bad_request", status: 400 });
  const path = `/v1/machines/${encodeURIComponent(id)}`;
  const op = action === "delete"
    ? await ib(path, { method: "DELETE", headers: { "X-Confirm-Delete": id }, timeoutMs: WRITE_TIMEOUT_MS })
    : await ib(`${path}/${action}`, { method: "POST", body: {}, timeoutMs: WRITE_TIMEOUT_MS });
  return slimOperation(op);
}

/** Tien do 1 thao tac (long-poll toi da waitSeconds). */
export async function getOperation(opId, waitSeconds = 0) {
  if (!validId(opId)) throw new InstaBoxError("ID thao tác không hợp lệ", { code: "bad_request", status: 400 });
  const w = Math.max(0, Math.min(8, Math.floor(waitSeconds)));
  const op = await ib(`/v1/operations/${encodeURIComponent(opId)}${w ? `?wait=${w}s` : ""}`, { timeoutMs: (w + 6) * 1000 });
  return { ...slimOperation(op), machine: slimMachine(op?.machine) };
}

// ---------------------------------------------------------------------------- chay thu nghiem
function siteUrl() {
  const raw = String(process.env.SITE_URL || "https://tndie34.vercel.app").trim();
  try {
    const u = new URL(raw);
    return u.protocol === "https:" ? u.origin : "https://tndie34.vercel.app";
  } catch {
    return "https://tndie34.vercel.app";
  }
}

/** Kich ban kiem tra co san (admin chon, khong can go lenh). */
export function presets() {
  const site = siteUrl();
  return {
    health: {
      label: "Sức khỏe máy",
      cmd: "echo \"$(uname -sr) · $(nproc) vCPU · RAM $(free -m | awk 'NR==2{print $2}') MiB\"; df -h /data | awk 'NR==2{print \"/data: \"$3\" / \"$2\" (\"$5\")\"}'; uptime -p",
    },
    toolchain: {
      label: "Bộ công cụ",
      cmd: "for c in node npm python3 go docker git; do printf '%-8s ' \"$c\"; ($c --version 2>/dev/null || $c version 2>/dev/null) | head -1 || echo 'không có'; done",
    },
    site: {
      label: "Kiểm thử website từ sandbox",
      // Goi trang that tu IP ben ngoai: route chinh 200, /cinema/abc 404 that, header CSP co mat
      cmd: `ok=0; bad=0; for p in / /cinema /pricing /arcade /cinema/abc; do c=$(curl -s -o /dev/null -w '%{http_code} %{time_total}s' -A 'Mozilla/5.0 TocVinhuni-Sandbox' --max-time 15 "${site}$p"); want=200; [ "$p" = /cinema/abc ] && want=404; if [ "\${c%% *}" = "$want" ]; then ok=$((ok+1)); s=PASS; else bad=$((bad+1)); s=FAIL; fi; echo "$s $p -> $c"; done; csp=$(curl -sI --max-time 15 "${site}/" | grep -ci '^content-security-policy:'); echo "CSP header: $csp"; echo "== $ok đạt · $bad lỗi"; [ $bad -eq 0 ] && [ "$csp" -ge 1 ]`,
    },
  };
}

const MAX_CMD = 2000;
const MAX_OUT = 6000;

/** Chay lenh trong sandbox (bash -lc). timeoutSeconds 5..40; HTTP timeout = lenh + 10 giay. */
export async function runInSandbox(id, { preset, cmd, timeoutSeconds = 30 } = {}) {
  if (!validId(id)) throw new InstaBoxError("ID máy không hợp lệ", { code: "bad_request", status: 400 });
  const p = preset ? presets()[preset] : null;
  if (preset && !p) throw new InstaBoxError("Kịch bản không tồn tại", { code: "bad_request", status: 400 });
  const command = p ? p.cmd : String(cmd || "").trim();
  if (!command) throw new InstaBoxError("Chưa nhập lệnh", { code: "bad_request", status: 400 });
  if (command.length > MAX_CMD) throw new InstaBoxError(`Lệnh dài quá ${MAX_CMD} ký tự`, { code: "bad_request", status: 400 });
  const secs = Math.max(5, Math.min(EXEC_MAX_SECONDS, Math.round(Number(timeoutSeconds) || 30)));
  const t0 = Date.now();
  const r = await ib(`/v1/machines/${encodeURIComponent(id)}/exec`, {
    method: "POST", idempotent: false, body: { cmd: command, timeoutSeconds: secs }, timeoutMs: (secs + 10) * 1000,
  });
  const cut = (s) => {
    const t = String(s || "");
    return t.length > MAX_OUT ? `${t.slice(0, MAX_OUT)}\n… (cắt bớt ${t.length - MAX_OUT} ký tự)` : t;
  };
  return {
    label: p?.label || "Lệnh tùy chọn",
    command: p ? `[${preset}]` : command.slice(0, 300),
    exitCode: Number.isFinite(r?.exitCode) ? r.exitCode : null,
    timedOut: Boolean(r?.timedOut),
    truncated: Boolean(r?.truncated),
    oomKilled: Boolean(r?.oomKilled),
    stdout: cut(r?.stdout),
    stderr: cut(r?.stderr),
    error: r?.error ? String(r.error).slice(0, 200) : null,
    ms: Date.now() - t0,
    timeoutSeconds: secs,
  };
}

/** Tom tat 1 lan chay cho Telegram (khong chua lenh tuy chon day du). */
export function formatRunSummary(machine, run) {
  const ok = run.exitCode === 0 && !run.timedOut;
  const tail = (run.stdout || run.stderr || "").trim().split("\n").slice(-6).join("\n").slice(0, 600);
  return [
    `${ok ? "✅" : "❌"} InstaBox · ${run.label} trên ${machine}`,
    `Mã thoát: ${run.exitCode ?? "—"}${run.timedOut ? " (quá thời gian)" : ""} · ${(run.ms / 1000).toFixed(1)}s`,
    tail ? `\n${tail}` : "",
  ].filter(Boolean).join("\n");
}

/** 1 dong cho bao cao bao tri hang ngay (khong nem loi). */
export async function instaboxDigest(now = Date.now()) {
  if (!instaboxConfigured()) return { skipped: "chưa cấu hình" };
  const s = await instaboxStatus(now);
  if (!s.connected) return { error: Object.values(s.errors || {})[0] || "mất kết nối" };
  const running = s.machines.filter((m) => m.state === "running").length;
  const day = s.quota?.windows?.find((w) => w.window === "day");
  return { machines: s.machines.length, running, snapshots: s.snapshots.length, dayUsed: day?.used ?? null, dayMax: day?.max ?? null, tier: s.quota?.tier };
}
