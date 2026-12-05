// Trinh gia lap (Sandbox Emulator) - CHI chay phia server. Tao may InstaBox tu 1 snapshot, bat desktop va tra link
// stream de admin nhung vao <iframe>. Khoa INSTABOX_API_KEY chi doc o server (qua lib/instabox.js), khong gui ve client.
//
// Luat bao ve goi Free (50 luot/gio, 100 luot/ngay UTC):
//  - Khong bao gio tu khoi tao: chi khi admin bam "Khoi dong".
//  - Con < 10 luot (gio hoac ngay) -> tu choi (429 quota_low). Khong doc duoc han ngach -> tu choi (an toan).
//  - So luot = max(so lieu InstaBox, so dem rieng tren Turso) - 1 nguon loi van con nguon kia.
//  - Moi request co timeout ro rang; route launch co ngan sach thoi gian, qua han -> tra { pending } de client goi tiep.
//  - Nhieu tai khoan InstaBox (INSTABOX_API_KEY_2...): han ngach + so dem tinh RIENG tung tai khoan (poolQuota), may moi
//    tao o tai khoan dau tien con cho; thao tac theo ID may tu tim dung tai khoan (onMachine).
import { NextResponse } from "next/server";
import {
  InstaBoxError, PLAN_STARTS, WRITE_TIMEOUT_MS, computeQuota, currentAccount, describeError, ib, instaboxAccounts, onMachine, slimMachine, withAccount,
} from "./instabox";
import { db, dbConfigured } from "./db";

/** Origin cua trinh xem desktop (OpenAPI DesktopStream.url = `<dashboard>/desktop/{id}#token=...`). PHAI khop CSP frame-src. */
export const STREAM_ORIGIN = "https://dashboard.instabox.sh";
export const MIN_REMAINING = 10; // L3: con duoi 10 luot -> khong khoi tao
export const IDLE_SECONDS = 300; // tu tam dung sau 5 phut ranh (goi tra phi; goi Free co dinh 30 phut)
export const STREAM_TTL_SECONDS = 3600; // link het han sau 1 gio (chi chan ket noi moi)
export const LAUNCH_BUDGET_MS = 42_000; // < maxDuration 60s cua route
const DESKTOP_POLL_MS = 2500; // nhip hoi trang thai desktop trong 1 request khoi dong
export const SCREEN = { width: 1280, height: 800 };
/**
 * Do phan giai man hinh (VNC) theo muc chat luong: it diem anh hon -> it du lieu moi khung -> phan hoi nhanh hon
 * (nhat la mang VN -> may chu InstaBox o xa). InstaBox cho phep 800-2560 x 600-1600.
 */
export const SCREENS = {
  smooth: { width: 960, height: 600 },
  balanced: SCREEN,
  sharp: { width: 1600, height: 1000 },
};
export const screenOf = (key) => SCREENS[key] || SCREEN;

const MACHINE_RE = /^m_[a-z2-7]{26}$/;
const SNAPSHOT_RE = /^(sn|im)_[a-z2-7]{26}$/;
export const validMachineId = (id) => MACHINE_RE.test(String(id || ""));
export const validSnapshotId = (id) => SNAPSHOT_RE.test(String(id || ""));

const TAG = { app: "tocvinhuni", via: "emulator" };
export const isEmulator = (m) => m?.metadata?.app === TAG.app && m?.metadata?.via === TAG.via;

// ---------------------------------------------------------------------------- snapshot
/** Snapshot co dinh tu env (INSTABOX_SNAPSHOT_ID). Khong co -> admin chon tu danh sach snapshot that cua tai khoan. */
export function configuredSnapshot() {
  const raw = String(process.env.INSTABOX_SNAPSHOT_ID || "").trim();
  if (!raw) return { id: null, locked: false };
  return validSnapshotId(raw) ? { id: raw, locked: true } : { id: null, locked: true, invalid: true };
}

const NOT_READY = /fail|error|delet|creat|pend|sav/i;

export async function listSnapshots() {
  const r = await ib("/v1/snapshots", { timeoutMs: 6000 });
  return (r?.snapshots || [])
    .filter((s) => validSnapshotId(s?.id))
    .map((s) => ({ id: s.id, name: String(s.name || s.id).slice(0, 80), ready: !NOT_READY.test(String(s.status || "ready")), createdAt: s.createdAt || null, account: currentAccount() }));
}

/** Snapshot cua MOI tai khoan (moi muc co `account`). Tai khoan loi -> bo qua; tat ca loi -> nem loi dau tien. */
export async function listAllSnapshots() {
  const list = instaboxAccounts();
  if (list.length <= 1) return listSnapshots();
  const per = await Promise.all(list.map((a) => withAccount(a.n, listSnapshots).then((v) => ({ v }), (e) => ({ e }))));
  if (per.every((x) => x.e)) throw per[0].e;
  return per.flatMap((x) => x.v || []);
}

/**
 * Snapshot dung de khoi tao: env (neu co) hoac lua chon cua admin - CHI khi no co that trong tai khoan.
 * Tra { id, accounts } - accounts = cac tai khoan chua snapshot (null = khong ro / moi tai khoan; snapshot gan voi tai khoan).
 */
async function resolveSnapshot(choice) {
  const env = configuredSnapshot();
  if (env.invalid) throw new InstaBoxError("", { code: "snapshot_invalid", status: 500 });
  const multi = instaboxAccounts().length > 1;
  if (env.id) {
    if (!multi) return { id: env.id, accounts: null };
    const owners = (await listAllSnapshots().catch(() => [])).filter((s) => s.id === env.id).map((s) => s.account);
    return { id: env.id, accounts: owners.length ? owners : null };
  }
  if (!validSnapshotId(choice)) throw new InstaBoxError("", { code: "snapshot_required", status: 400 });
  const found = (await listAllSnapshots()).filter((s) => s.id === choice);
  if (!found.length) throw new InstaBoxError("", { code: "snapshot_unknown", status: 400 });
  if (!found.some((s) => s.ready)) throw new InstaBoxError("", { code: "snapshot_not_ready", status: 409 });
  return { id: choice, accounts: multi ? found.filter((s) => s.ready).map((s) => s.account) : null };
}

// ---------------------------------------------------------------------------- so dem rieng (Turso)
const LEDGER_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS sandbox_launches (
    machine_id TEXT PRIMARY KEY,
    snapshot_id TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    stopped_at INTEGER
  )`,
  "CREATE INDEX IF NOT EXISTS idx_sandbox_launches_created ON sandbox_launches (created_at)",
];
const LEDGER_TIMEOUT_MS = 4000;
// Them cot account (nhieu tai khoan InstaBox) cho bang cu - da co cot -> SQLite bao loi "duplicate column" -> bo qua
const migrateLedger = () => db().execute("ALTER TABLE sandbox_launches ADD COLUMN account INTEGER NOT NULL DEFAULT 1").catch(() => null);
let ledgerReady = null;

export function withTimeout(promise, ms) {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), ms); })]).finally(() => clearTimeout(timer));
}

export async function ledger(fn) {
  if (!dbConfigured()) return null;
  try {
    ledgerReady ??= db().batch(LEDGER_SCHEMA, "write").then(migrateLedger).catch((err) => {
      ledgerReady = null;
      throw err;
    });
    return await withTimeout(ledgerReady.then(() => fn(db())), LEDGER_TIMEOUT_MS);
  } catch {
    return null; // so dem phu: loi Turso khong chan thao tac (InstaBox van la nguon chinh)
  }
}

/** So lan khoi tao trong 60 giay / 60 phut qua va trong ngay UTC hien tai cua TAI KHOAN HIEN TAI (Turso). null khi loi Turso. */
async function ledgerCounts(now) {
  const dayStart = Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate());
  return ledger(async (c) => {
    const r = await c.execute({
      sql: `SELECT SUM(CASE WHEN created_at > ? THEN 1 ELSE 0 END) AS minute, SUM(CASE WHEN created_at > ? THEN 1 ELSE 0 END) AS hour,
              SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS day FROM sandbox_launches WHERE created_at >= ? AND account = ?`,
      args: [now - 60_000, now - 3_600_000, dayStart, Math.min(dayStart, now - 3_600_000), currentAccount()],
    });
    const row = r.rows[0] || {};
    return { minute: Number(row.minute) || 0, hour: Number(row.hour) || 0, day: Number(row.day) || 0 };
  });
}

/** Ghi so dem rieng (dung chung cho Trinh gia lap + Dien thoai Cloud: cung tieu luot tao may cua InstaBox). */
export const recordLaunch = (machineId, snapshotId, now) => ledger((c) => c.execute({
  sql: "INSERT OR IGNORE INTO sandbox_launches (machine_id, snapshot_id, created_at, account) VALUES (?, ?, ?, ?)",
  args: [machineId, snapshotId, now, currentAccount()],
}));
export const recordStop = (machineId, now) => ledger((c) => c.execute({
  sql: "UPDATE sandbox_launches SET stopped_at = ? WHERE machine_id = ? AND stopped_at IS NULL",
  args: [now, machineId],
}));

// ---------------------------------------------------------------------------- han ngach
/**
 * Han ngach cho trinh gia lap: { tier, minute, hour, day: { used, max, remaining }, remaining, canLaunch, source, slot, sessions }.
 * `match` chon may thuoc tinh nang nao (mac dinh: Trinh gia lap) de liet ke trong `sessions`; `machines` = moi may (slim).
 * Nem loi khi KHONG doc duoc ca usage lan danh sach may (mat ket noi / sai khoa) -> route tu choi khoi tao.
 */
export async function emulatorQuota(now = Date.now(), match = isEmulator) {
  const [usage, list, local] = await Promise.all([
    ib("/v1/usage", { timeoutMs: 6000 }).then((v) => ({ v }), (e) => ({ e })),
    ib("/v1/machines?limit=50", { timeoutMs: 6000 }).then((v) => ({ v }), (e) => ({ e })),
    ledgerCounts(now),
  ]);
  if (usage.e && list.e) throw usage.e;
  const n = currentAccount();
  const raw = (list.v?.machines || []).map((m) => ({ ...m, account: n }));
  const quota = computeQuota(usage.v || {}, raw, now);
  const plan = PLAN_STARTS[quota.tier] || PLAN_STARTS.free;
  const win = (name) => {
    const w = quota.windows.find((x) => x.window === name);
    const max = w ? w.max : plan[name];
    const used = Math.max(w?.used || 0, local?.[name] || 0);
    return { used, max, remaining: max == null ? null : Math.max(0, max - used) };
  };
  const minute = win("minute");
  const hour = win("hour");
  const day = win("day");
  const rem = [hour.remaining, day.remaining].filter((x) => x != null);
  const remaining = rem.length ? Math.min(...rem) : null; // null: goi tinh phi luot vuot (khong co tran)
  const alive = (m) => !["deleting", "deleted"].includes(String(m?.state || ""));
  const sessions = raw.filter((m) => match(m) && alive(m)).map(slimMachine);
  return {
    tier: quota.tier,
    minute,
    hour,
    day,
    remaining,
    canLaunch: remaining == null || remaining >= MIN_REMAINING,
    resetAt: quota.resetAt,
    source: `${quota.source}${local ? "+turso" : ""}`,
    slot: quota.slots.machines,
    sessions,
    machines: raw.filter(alive),
    account: n,
  };
}

const slotFree = (q) => !(q.slot?.max && q.slot.used >= q.slot.max);
const launchable = (q) => slotFree(q) && q.canLaunch && q.minute?.remaining !== 0;

/**
 * Han ngach GOP cua moi tai khoan InstaBox. 1 tai khoan -> y het emulatorQuota. Nhieu tai khoan:
 *  - so luot (phut / gio / ngay), canLaunch... = cua tai khoan se duoc dung (`account`: dau tien con cho + du luot);
 *  - slot = tong so may / tong suc chua; machines / sessions = gop (moi may co `account`);
 *  - accounts = [{ n, quota } | { n, error }] de chon tai khoan khi tao may. Moi tai khoan deu loi -> nem loi dau tien.
 */
export async function poolQuota(now = Date.now(), match = isEmulator) {
  const list = instaboxAccounts();
  if (list.length <= 1) {
    const q = await emulatorQuota(now, match);
    return { ...q, accounts: [{ n: q.account, quota: q }] };
  }
  const per = await Promise.all(list.map((a) => withAccount(a.n, () => emulatorQuota(now, match)).then((quota) => ({ n: a.n, quota }), (error) => ({ n: a.n, error }))));
  const ok = per.filter((p) => p.quota);
  if (!ok.length) throw per[0].error;
  const pick = ok.find((p) => launchable(p.quota)) || ok.find((p) => slotFree(p.quota)) || ok[0];
  const maxes = ok.map((p) => p.quota.slot?.max);
  return {
    ...pick.quota,
    canLaunch: ok.some((p) => slotFree(p.quota) && p.quota.canLaunch) || (!ok.some((p) => slotFree(p.quota)) && pick.quota.canLaunch),
    slot: { used: ok.reduce((t, p) => t + (p.quota.slot?.used || 0), 0), max: maxes.every((x) => x) ? maxes.reduce((t, x) => t + x, 0) : null },
    sessions: ok.flatMap((p) => p.quota.sessions),
    machines: ok.flatMap((p) => p.quota.machines),
    account: pick.n,
    accounts: per,
  };
}

/**
 * Tai khoan de tao may moi: con slot + qua duoc assertQuota (+ chua snapshot neu `allowed` != null).
 * Khong co -> nem dung loi nhu khi chi co 1 tai khoan: het luot (quota_low / minute_full) hoac het may (`fullCode`).
 */
export function chooseAccount(pool, { allowed = null, fullCode = "slot_full", extra = {}, lane = 0 } = {}) {
  const ok = pool.accounts.filter((p) => p.quota && (!allowed || allowed.includes(p.n)));
  const free = ok.filter((p) => slotFree(p.quota));
  // lane: mo nhieu may CUNG LUC (vd. "Bat 2 may") -> moi request lay 1 tai khoan con trong khac nhau, khong tranh nhau 1 slot
  const usable = free.filter((p) => launchable(p.quota));
  if (usable.length) return usable[Math.max(0, Math.trunc(lane) || 0) % usable.length].n;
  if (free.length) assertQuota(free[0].quota); // nem quota_low / minute_full cua tai khoan con slot
  assertQuota(ok[0]?.quota || pool);
  throw Object.assign(new InstaBoxError("", { code: fullCode, status: 409 }), { quota: pool, ...extra });
}

/** Trang thai cho nut "Khoi dong" (GET /api/admin/sandbox/launch). */
export async function emulatorStatus(now = Date.now()) {
  const snap = configuredSnapshot();
  const [quota, snapshots] = await Promise.all([
    poolQuota(now),
    snap.locked ? Promise.resolve(null) : listAllSnapshots().catch(() => []),
  ]);
  const { machines: _all, accounts, ...publicQuota } = quota; // khong gui danh sach may tho ve trinh duyet
  publicQuota.accounts = accounts.length > 1 ? accounts.map((p) => ({ n: p.n, ok: Boolean(p.quota), slot: p.quota?.slot || null })) : undefined;
  return {
    configured: true,
    snapshot: { id: snap.id, locked: snap.locked, invalid: Boolean(snap.invalid) },
    snapshots: snapshots ? snapshots.filter((s) => s.ready) : null,
    quota: publicQuota,
    minRemaining: MIN_REMAINING,
    checkedAt: new Date(now).toISOString(),
  };
}

// ---------------------------------------------------------------------------- vong doi
export async function getMachine(id) {
  return ib(`/v1/machines/${encodeURIComponent(id)}`, { timeoutMs: 6000 });
}

/** Cho 1 thao tac den khi xong / that bai / het ngan sach. { done } | { pending }. */
export async function waitOperation(opId, deadline) {
  if (!opId) return { done: true };
  for (;;) {
    const left = deadline - Date.now();
    if (left < 3000) return { pending: true };
    const wait = Math.max(1, Math.min(8, Math.floor((left - 2000) / 1000)));
    const op = await ib(`/v1/operations/${encodeURIComponent(opId)}?wait=${wait}s`, { timeoutMs: (wait + 5) * 1000 });
    if (op?.state === "succeeded") return { done: true };
    if (op?.state === "failed") {
      const e = op.error || {};
      throw new InstaBoxError(String(e.message || "operation failed"), { code: String(e.code || "operation_failed"), status: 502, retryAfter: e.retryAfterSeconds, reason: e.reason });
    }
  }
}

const WAKE = { suspended: "resume", stopped: "start" };
const BUSY = new Set(["creating", "starting", "resuming", "stopping", "suspending"]);

/**
 * Dua may toi trang thai: dang chay + desktop bat + link stream. Tra { iframeUrl, expiresAt } hoac { pending, phase }.
 * Chi lam viec voi may `match` chap nhan (mac dinh: may do trinh gia lap tao, metadata via=emulator).
 */
export async function bringUp(id, deadline, { match = isEmulator, denied = "not_emulator", screen = SCREEN } = {}) {
  const waited = new Set(); // moi thao tac chi cho 1 lan (operationId cu con sot -> khong lap vo ich)
  for (let round = 0; round < 4; round++) {
    const m = await getMachine(id);
    if (!match(m)) throw new InstaBoxError("", { code: denied, status: 403 });
    const state = String(m.state || "");
    if (["deleting", "deleted", "error"].includes(state)) throw new InstaBoxError(state, { code: "machine_gone", status: 410 });
    // May co thao tac DANG CHAY (vd. admin vua bam Khoi dong, hoac dang xoa) du trang thai nhin "stopped":
    // cho thao tac do xong roi xem lai, khong gui them start/resume (InstaBox se tra operation_conflict)
    if (m.operationId && !waited.has(m.operationId) && !BUSY.has(state) && state !== "running") {
      waited.add(m.operationId);
      const r = await waitOperation(m.operationId, deadline);
      if (r.pending) return { pending: true, phase: WAKE[state] === "resume" ? "resuming" : "starting" };
      continue;
    }
    if (state === "running") break;
    if (BUSY.has(state)) {
      const r = await waitOperation(m.operationId, deadline);
      if (r.pending) return { pending: true, phase: state };
      if (!m.operationId) await new Promise((ok) => setTimeout(ok, 1500));
      continue;
    }
    if (WAKE[state]) {
      let op;
      try {
        op = await ib(`/v1/machines/${encodeURIComponent(id)}/${WAKE[state]}`, { method: "POST", body: {}, timeoutMs: WRITE_TIMEOUT_MS });
      } catch (err) {
        // Vua co thao tac khac chen vao (giua luc doc trang thai va gui lenh) -> doc lai may o vong sau
        if (err instanceof InstaBoxError && err.code === "operation_conflict") {
          await new Promise((ok) => setTimeout(ok, 1500));
          continue;
        }
        throw err;
      }
      const r = await waitOperation(op?.id, deadline);
      if (r.pending) return { pending: true, phase: WAKE[state] === "resume" ? "resuming" : "starting" };
      continue;
    }
    return { pending: true, phase: state || "unknown" };
  }
  if (deadline - Date.now() < 4000) return { pending: true, phase: "desktop" };

  // Desktop: start khong cai dat qua HTTP -> neu chua cai (snapshot khong co desktop) thi gui install.
  // Cho NGAY TRONG request nay (hoi lai moi ~2,5 giay toi khi het ngan sach) thay vi tra pending ngay -> trinh duyet
  // khong phai gui hang loat request ngan, Android hien ngay khi desktop bat (thuong ~20 giay).
  let installAsked = false;
  for (;;) {
    const d = await ib(`/v1/machines/${encodeURIComponent(id)}/desktop`, { method: "POST", body: { action: "start", ...screen }, timeoutMs: 30_000 });
    let phase = null;
    if (!d?.installed) {
      if (d?.failed) throw new InstaBoxError(String(d.log || "").slice(-160), { code: "desktop_install_failed", status: 502 });
      if (!d?.installing && !installAsked) {
        installAsked = true;
        await ib(`/v1/machines/${encodeURIComponent(id)}/desktop`, { method: "POST", body: { action: "install" }, timeoutMs: 30_000 });
      }
      phase = "desktop_install";
    } else if (!d.running) phase = "desktop";
    if (!phase) break;
    if (deadline - Date.now() < DESKTOP_POLL_MS + 6000) return { pending: true, phase };
    await new Promise((ok) => setTimeout(ok, DESKTOP_POLL_MS));
  }

  const s = await ib(`/v1/machines/${encodeURIComponent(id)}/desktop/stream`, {
    method: "POST", body: { viewOnly: false, ttlSeconds: STREAM_TTL_SECONDS }, timeoutMs: WRITE_TIMEOUT_MS,
  });
  return { iframeUrl: checkStreamUrl(s?.url), expiresAt: s?.expiresAt || null };
}

/** Chi chap nhan link cua trinh xem InstaBox (https://dashboard.instabox.sh/desktop/...) - dung origin CSP cho phep. */
export function checkStreamUrl(raw) {
  let u;
  try {
    u = new URL(String(raw || ""));
  } catch {
    throw new InstaBoxError("", { code: "stream_url_invalid", status: 502 });
  }
  if (u.origin !== STREAM_ORIGIN || !u.pathname.startsWith("/desktop/") || u.username || u.password) {
    throw new InstaBoxError(u.origin, { code: "stream_url_invalid", status: 502 });
  }
  return u.toString();
}

/**
 * Khoi dong: { sandboxId? } -> tiep tuc 1 lan khoi dong dang do (khong ton luot); khong co -> tao may moi tu snapshot.
 * Tra { iframeUrl, sandboxId, expiresAt } | { pending, sandboxId, phase }.
 */
export async function launchEmulator({ sandboxId, snapshotId } = {}, now = Date.now(), budgetMs = LAUNCH_BUDGET_MS) {
  const deadline = Date.now() + budgetMs; // dong ho that (now chi dung cho han ngach / so dem)
  if (sandboxId !== undefined && sandboxId !== null && sandboxId !== "") {
    if (!validMachineId(sandboxId)) throw new InstaBoxError("", { code: "bad_request", status: 400 });
    return { sandboxId, ...(await onMachine(sandboxId, () => guarded(sandboxId, () => bringUp(sandboxId, deadline)))) };
  }

  const pool = await poolQuota(now);
  const existing = pool.sessions[0];
  const full = { fullCode: existing ? "emulator_exists" : "slot_full", extra: { sandboxId: existing?.id || null } };
  let account = chooseAccount(pool, full); // han ngach / slot kiem tra TRUOC snapshot (giu thu tu loi nhu ban 1 tai khoan)
  const snap = await resolveSnapshot(snapshotId);
  if (snap.accounts && !snap.accounts.includes(account)) account = chooseAccount(pool, { ...full, allowed: snap.accounts });
  return withAccount(account, () => createEmulator(pool.accounts.find((p) => p.n === account).quota, snap.id, now, deadline));
}

async function createEmulator(quota, snapshot, now, deadline) {
  const body = { name: `emu-${now.toString(36)}`, snapshotId: snapshot, failFast: true, vault: false, metadata: { ...TAG } };
  // Goi Free co dinh tam dung sau 30 phut ranh (gia tri khac bi tu choi) -> chi dat 5 phut cho goi tra phi
  if (quota.tier && quota.tier !== "free") body.autoSuspendAfterSeconds = IDLE_SECONDS;
  const op = await ib("/v1/machines", { method: "POST", body, timeoutMs: WRITE_TIMEOUT_MS });
  const id = op?.machineId;
  if (!validMachineId(id)) throw new InstaBoxError("", { code: "invalid_response", status: 502 });
  await recordLaunch(id, snapshot, now);

  return { sandboxId: id, ...(await guarded(id, async () => {
    const r = await waitOperation(op.id, deadline);
    if (r.pending) return { pending: true, phase: "creating" };
    return bringUp(id, deadline);
  })) };
}

/** L3: con < MIN_REMAINING luot (gio / ngay) -> 429 quota_low; het luot trong phut -> 429 minute_full (thu lai sau 60 giay). */
export function assertQuota(quota) {
  if (!quota.canLaunch) {
    const which = quota.day.remaining != null && quota.day.remaining === quota.remaining ? "day" : "hour";
    throw Object.assign(new InstaBoxError("", { code: "quota_low", status: 429 }), { which, quota });
  }
  if (quota.minute?.remaining === 0) {
    throw Object.assign(new InstaBoxError("", { code: "minute_full", status: 429, retryAfter: 60 }), { quota });
  }
}

/** Loi sau khi da co may -> gan sandboxId vao loi de client van hien nut "Ngat ket noi" (khong de may treo). */
export async function guarded(id, fn) {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof InstaBoxError) err.sandboxId = id;
    throw err;
  }
}

/** Ngat ket noi: thu hoi link stream (dong viewer ngay) roi XOA may (giai phong slot, dung tinh gio chay). */
export async function stopEmulator(sandboxId, now = Date.now()) {
  if (!validMachineId(sandboxId)) throw new InstaBoxError("", { code: "bad_request", status: 400 });
  return onMachine(sandboxId, () => stopEmulatorHere(sandboxId, now));
}

async function stopEmulatorHere(sandboxId, now) {
  let m;
  try {
    m = await getMachine(sandboxId);
  } catch (err) {
    if (err instanceof InstaBoxError && err.status === 404) {
      await recordStop(sandboxId, now);
      return { success: true, alreadyGone: true };
    }
    throw err;
  }
  if (!isEmulator(m)) throw new InstaBoxError("", { code: "not_emulator", status: 403 });
  if (["deleting", "deleted"].includes(m.state)) {
    await recordStop(sandboxId, now);
    return { success: true, alreadyGone: true };
  }
  await ib(`/v1/machines/${encodeURIComponent(sandboxId)}/desktop/stream`, { method: "DELETE", timeoutMs: 6000 }).catch(() => null);
  const op = await ib(`/v1/machines/${encodeURIComponent(sandboxId)}`, {
    method: "DELETE", headers: { "X-Confirm-Delete": sandboxId }, timeoutMs: WRITE_TIMEOUT_MS,
  });
  await recordStop(sandboxId, now);
  return { success: true, operationId: op?.id || null };
}

// ---------------------------------------------------------------------------- loi -> HTTP
const MESSAGES = {
  quota_low: (e) => {
    const w = e.which === "day" ? e.quota?.day : e.quota?.hour;
    const label = e.which === "day" ? "hôm nay (UTC, reset 00:00 UTC = 07:00 giờ VN)" : "trong 60 phút qua";
    return `Chỉ còn ${w?.remaining ?? "?"} lượt khởi tạo ${label} – dưới ${MIN_REMAINING} nên không khởi động để bảo vệ gói Free`;
  },
  minute_full: (e) => `Đã dùng ${e.quota?.minute?.used ?? "?"}/${e.quota?.minute?.max ?? 3} lượt tạo máy trong phút này – thử lại sau 1 phút`,
  emulator_exists: () => "Đã có 1 phiên giả lập đang giữ máy – kết nối lại hoặc Ngắt kết nối trước khi khởi động mới",
  slot_full: (e) => `Đã đủ ${e.quota?.slot?.used}/${e.quota?.slot?.max} máy của gói – dọn dẹp máy cũ ở bảng InstaBox Sandbox trước`,
  snapshot_required: () => "Chưa chọn snapshot (hoặc đặt INSTABOX_SNAPSHOT_ID trên server)",
  snapshot_unknown: () => "Snapshot không có trong tài khoản InstaBox",
  snapshot_not_ready: () => "Snapshot chưa sẵn sàng – đợi lưu xong",
  snapshot_invalid: () => "INSTABOX_SNAPSHOT_ID sai định dạng (cần sn_ + 26 ký tự)",
  not_emulator: () => "Máy này không do Trình giả lập tạo – không thao tác được ở đây",
  machine_gone: () => "Máy đã bị xóa / lỗi – khởi động phiên mới",
  stream_url_invalid: () => "InstaBox trả link stream từ domain lạ – đã chặn (CSP chỉ cho phép dashboard.instabox.sh)",
  desktop_install_failed: () => "Không cài được desktop trong máy",
  invalid_response: () => "InstaBox trả dữ liệu không hợp lệ",
  permission_denied: () => "InstaBox chỉ cho NGƯỜI TẠO MÁY tạo link stream: INSTABOX_API_KEY phải là personal key (quyền machines:write), không phải workspace key",
};

const STATUS = {
  quota_low: 429, minute_full: 429, rate_limited: 429, quota_exceeded: 429, emulator_exists: 409, slot_full: 409, operation_conflict: 409, snapshot_not_ready: 409,
  bad_request: 400, snapshot_required: 400, snapshot_unknown: 400, not_emulator: 403, machine_gone: 410,
  not_configured: 503, snapshot_invalid: 503, timeout: 504, network: 502,
};

/** Loi -> HTTP (thong bao tieng Viet, khong lo khoa). `extra` = { messages, status } rieng cua tung tinh nang. */
export function emulatorError(err, extra = {}) {
  const known = err instanceof InstaBoxError;
  const code = known ? err.code : "internal";
  const status = extra.status?.[code] || STATUS[code] || (known && err.status === 404 ? 404 : known ? 502 : 500);
  const error = known ? (extra.messages?.[code]?.(err) || MESSAGES[code]?.(err) || describeError(err)) : "Lỗi máy chủ";
  const body = { error, code };
  if (known && err.sandboxId) body.sandboxId = err.sandboxId;
  if (known && err.retryAfter) body.retryAfter = err.retryAfter;
  if (known && err.quota) body.quota = { remaining: err.quota.remaining, minute: err.quota.minute, hour: err.quota.hour, day: err.quota.day, resetAt: err.quota.resetAt };
  const res = NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
  if (known && err.retryAfter) res.headers.set("Retry-After", String(Math.ceil(err.retryAfter)));
  return res;
}
