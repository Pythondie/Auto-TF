// Dien thoai Cloud (Cloud Android) - CHI chay phia server, CHI cho admin + nguoi co MA RIENG (lib/phone-access).
// Tao may InstaBox tu template `android` (Android 14 chay trong container tren chinh kernel cua may, hien tren desktop)
// hoac tu snapshot duoc phep, bat desktop va tra link trinh xem de nhung <iframe>. Khoa INSTABOX_API_KEY chi doc o server.
//
// Goi Free cua InstaBox chi co 1 may (ke ca may dang dung) -> dung chung giua admin / nguoi co ma:
//  - Moi may gan metadata { app, via: "phone", owner } (owner = "admin" hoac bam cua ma quyen ngau nhien tren cookie).
//  - Chi chu may (hoac admin) ket noi lai / ngat. Nguoi khac thay "may dang ban", khong thay ID.
//  - Nguoi co ma (role "code"; ten bien moi truong *_VIP_* giu tu ban cu): toi da INSTABOX_PHONE_VIP_DAILY phien / ngay UTC va PHONE_MAX_MINUTES phut / phien (het gio -> server tu xoa may).
//  - Luat bao ve han ngach cua Trinh gia lap van ap dung: con < 10 luot (gio / ngay) -> tu choi; het luot trong phut -> 429.
//  - Nhieu tai khoan InstaBox (INSTABOX_API_KEY_2...): moi tai khoan them 1 may -> nhieu nguoi dung cung luc. May moi tao o
//    tai khoan dau tien con cho + du luot; ket noi lai / ngat tu tim dung tai khoan theo ID may.
//  - Chay SONG SONG: admin mo duoc nhieu may cung luc (toi da so may con trong); nguoi co ma mac dinh 1 (INSTABOX_PHONE_VIP_PARALLEL).
//  - Nhip tim (ping) moi ~45 giay khi dang xem; dong tab / tai lai -> "detach" (KHONG xoa ngay): mo lai trong 45 giay ->
//    ket noi lai dung may cu (khong ton luot, vai giay). Route detach cho het 45 giay roi tu xoa neu khong ai quay lai
//    (reapDetached); du phong: 4 phut mat nhip tim / detach qua han -> thu hoi o lan doc trang thai / khoi dong ke tiep.
//  - GIU MAY CUA ADMIN (mac dinh bat, INSTABOX_PHONE_ADMIN_KEEP=0 de tat): may admin KHONG BAO GIO tu xoa. "Tat may",
//    dong tab, mat nhip tim -> chi DUNG may (o dia giu nguyen: app, tai khoan, file Android con het); lan sau "Bat may"
//    khoi dong lai dung may do. Chi xoa khi admin bam "Xoa may" (wipe). Phien nguoi co ma van xoa nhu cu (slot dung chung).
import crypto from "node:crypto";
import { InstaBoxError, WRITE_TIMEOUT_MS, currentAccount, ib, onMachine, slimMachine, withAccount } from "./instabox";
import {
  MIN_REMAINING, bringUp, chooseAccount, emulatorError, getMachine, guarded, ledger, listAllSnapshots, poolQuota, recordLaunch, recordStop,
  validMachineId, validSnapshotId, waitOperation, IDLE_SECONDS, LAUNCH_BUDGET_MS, screenOf,
} from "./sandbox-emulator";

export const PHONE_TEMPLATE = "android";
export const TEMPLATE_SOURCE = `template:${PHONE_TEMPLATE}`;
const TAG = { app: "tocvinhuni", via: "phone" };
export const isPhone = (m) => m?.metadata?.app === TAG.app && m?.metadata?.via === TAG.via;

const intEnv = (name, def, min, max) => {
  const n = Math.round(Number(process.env[name]));
  return Number.isFinite(n) && n >= min && n <= max ? n : def;
};
/** So phien Cloud toi da / nguoi co ma / ngay UTC (mac dinh 3). */
export const vipDaily = () => intEnv("INSTABOX_PHONE_VIP_DAILY", 3, 1, 20);
/** Thoi luong toi da 1 phien cua nguoi co ma, phut (mac dinh 30; goi Free cat moi lan chay o 120 phut). */
export const maxMinutes = () => intEnv("INSTABOX_PHONE_MAX_MINUTES", 30, 5, 120);
/** So may 1 nguoi co ma duoc giu CUNG LUC (mac dinh 1 - cong bang khi may it). Admin: khong gioi han (chi theo so may con trong). */
export const vipParallel = () => intEnv("INSTABOX_PHONE_VIP_PARALLEL", 1, 1, 5);
export const parallelLimit = (actor) => (actor.role === "admin" ? Infinity : vipParallel());
/** Mo lai trang trong khoang nay sau khi dong / tai lai -> giu may cu. */
export const DETACH_GRACE_MS = 45_000;
/** Mat nhip tim lau hon -> coi nhu tab da chet (mat mang / treo may). */
export const HEARTBEAT_STALE_MS = 4 * 60_000;

// ---------------------------------------------------------------------------- quyen
/**
 * Ai dang goi: { role: "admin" | "code", owner }. Con lai -> nem 403 phone_locked.
 * `access` lay tu accessOf() (lib/members); `grant` = gid cua cookie ma rieng da ky HMAC (lib/phone-access) hoac null.
 */
export function phoneActor(access, grant = null) {
  if (access?.role === "admin") return { role: "admin", owner: "admin" };
  if (typeof grant === "string" && grant) {
    const owner = `c_${crypto.createHash("sha256").update(`phone|${grant}`).digest("hex").slice(0, 16)}`;
    return { role: "code", owner };
  }
  throw Object.assign(new InstaBoxError("", { code: "phone_locked", status: 403 }), { role: access?.role || "guest" });
}

const ownerOf = (m) => String(m?.metadata?.owner || "");
/** Giu may admin (dung thay vi xoa) -> du lieu Android con nguyen giua cac lan dung. */
export const adminKeep = () => !/^(0|false|off|no)$/i.test(String(process.env.INSTABOX_PHONE_ADMIN_KEEP ?? "").trim());
const keepsOwner = (owner) => owner === "admin" && adminKeep();
export const keeps = (m) => isPhone(m) && keepsOwner(ownerOf(m));
/** Trang thai "dang ngu": may dung / tam dung (hoac dang chuyen sang) - o dia van con. */
export const SLEEPING = new Set(["stopped", "stopping", "suspended", "suspending"]);
const canControl = (actor, m) => isPhone(m) && (actor.role === "admin" || ownerOf(m) === actor.owner);

// ---------------------------------------------------------------------------- nguon (template / snapshot)
/** Snapshot cho nguoi co ma duoc dung: INSTABOX_PHONE_SNAPSHOTS="sn_...,sn_..." (admin dat). Admin dung duoc moi snapshot san sang. */
export function vipSnapshotIds() {
  return String(process.env.INSTABOX_PHONE_SNAPSHOTS || "").split(/[\s,]+/).filter(validSnapshotId).slice(0, 10);
}

/** Danh sach nguon hop le cho actor. Loi doc snapshot -> chi con template android (khong chan tinh nang). */
export async function phoneSources(actor) {
  const sources = [{ id: TEMPLATE_SOURCE, kind: "template", label: "Android 14 (template android)" }];
  const allow = actor.role === "admin" ? null : new Set(vipSnapshotIds());
  if (allow && allow.size === 0) return sources;
  const snaps = await listAllSnapshots().catch(() => []);
  const byId = new Map();
  for (const s of snaps) {
    if (!s.ready || (allow && !allow.has(s.id))) continue;
    const seen = byId.get(s.id);
    if (seen) { seen.accounts.push(s.account); continue; }
    const src = { id: `snapshot:${s.id}`, kind: "snapshot", label: `Snapshot ${s.name}`, accounts: [s.account] };
    byId.set(s.id, src);
    sources.push(src);
  }
  return sources;
}

async function resolveSource(actor, source) {
  const id = String(source || TEMPLATE_SOURCE);
  if (id === TEMPLATE_SOURCE) return { templateId: PHONE_TEMPLATE, label: TEMPLATE_SOURCE };
  const snap = id.startsWith("snapshot:") ? id.slice(9) : "";
  if (!validSnapshotId(snap)) throw new InstaBoxError("", { code: "source_unknown", status: 400 });
  const found = (await phoneSources(actor)).find((s) => s.id === id);
  if (!found) throw new InstaBoxError("", { code: "source_unknown", status: 400 });
  return { snapshotId: snap, label: id, accounts: found.accounts }; // snapshot chi dung duoc trong tai khoan chua no
}

// ---------------------------------------------------------------------------- so phien (Turso)
const SESSION_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS cloud_phone_sessions (
    machine_id TEXT PRIMARY KEY,
    owner TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    stopped_at INTEGER,
    stop_reason TEXT
  )`,
  "CREATE INDEX IF NOT EXISTS idx_cloud_phone_owner ON cloud_phone_sessions (owner, created_at)",
];
// Cot nhip tim (them sau): bang cu -> ALTER; da co -> SQLite bao "duplicate column" -> bo qua
const SESSION_MIGRATIONS = ["ALTER TABLE cloud_phone_sessions ADD COLUMN last_seen INTEGER", "ALTER TABLE cloud_phone_sessions ADD COLUMN detached_at INTEGER"];
let sessionsReady = null;
const sessions = (fn) => ledger(async (c) => {
  sessionsReady ??= c.batch(SESSION_SCHEMA, "write").then(() => Promise.all(SESSION_MIGRATIONS.map((q) => c.execute(q).catch(() => null)))).catch((err) => {
    sessionsReady = null;
    throw err;
  });
  await sessionsReady;
  return fn(c);
});

const utcDayStart = (now) => Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate());

/** So phien nguoi co ma da mo trong ngay UTC. null = khong doc duoc Turso -> nguoi co ma bi tu choi (an toan), admin khong anh huong. */
async function usedToday(owner, now) {
  return sessions(async (c) => {
    const r = await c.execute({ sql: "SELECT COUNT(*) AS n FROM cloud_phone_sessions WHERE owner = ? AND created_at >= ?", args: [owner, utcDayStart(now)] });
    return Number(r.rows[0]?.n) || 0;
  });
}
const recordSession = (id, owner, source, now) => sessions((c) => c.execute({
  sql: "INSERT OR IGNORE INTO cloud_phone_sessions (machine_id, owner, source, created_at, last_seen) VALUES (?, ?, ?, ?, ?)",
  args: [id, owner, source, now, now],
}));

/** Nhip tim: tab con mo -> cap nhat last_seen, xoa dau detach. Chi phien cua chinh minh (admin: moi phien). Khong goi InstaBox. */
export async function touchSessions(actor, ids, now = Date.now()) {
  const list = [...new Set((ids || []).filter(validMachineId))].slice(0, 5);
  if (!list.length) return 0;
  const r = await sessions((c) => c.batch(list.map((id) => (actor.role === "admin"
    ? { sql: "UPDATE cloud_phone_sessions SET last_seen = ?, detached_at = NULL WHERE machine_id = ? AND stopped_at IS NULL", args: [now, id] }
    : { sql: "UPDATE cloud_phone_sessions SET last_seen = ?, detached_at = NULL WHERE machine_id = ? AND owner = ? AND stopped_at IS NULL", args: [now, id, actor.owner] })), "write"));
  return (r || []).reduce((t, x) => t + (Number(x?.rowsAffected) || 0), 0);
}

/** Dong tab / tai lai / dong cua so: danh dau detach (may con giu DETACH_GRACE_MS de ket noi lai). */
export async function detachSessions(actor, ids, now = Date.now()) {
  const list = [...new Set((ids || []).filter(validMachineId))].slice(0, 5);
  if (!list.length) return 0;
  const r = await sessions((c) => c.batch(list.map((id) => (actor.role === "admin"
    ? { sql: "UPDATE cloud_phone_sessions SET detached_at = ? WHERE machine_id = ? AND stopped_at IS NULL", args: [now, id] }
    : { sql: "UPDATE cloud_phone_sessions SET detached_at = ? WHERE machine_id = ? AND owner = ? AND stopped_at IS NULL", args: [now, id, actor.owner] })), "write"));
  return (r || []).reduce((t, x) => t + (Number(x?.rowsAffected) || 0), 0);
}

/**
 * Sau detach + DETACH_GRACE_MS: may nao van bi bo (khong co nhip tim / ket noi lai moi) -> xoa. Tra ID da xoa. Khong nem loi.
 * Goi tu after() cua route detach -> may khong chay khong khi nguoi dung da dong tab.
 */
export async function reapDetached(ids, now = Date.now()) {
  const list = [...new Set((ids || []).filter(validMachineId))].slice(0, 5);
  const gone = await abandonedIds(list, now).catch(() => []);
  // May admin duoc giu -> chi tat (giu du lieu); con lai -> xoa. Xet theo metadata CUA MAY (khong tin chu phien:
  // admin ket noi lai may cua nguoi co ma thi phien co the ghi "admin" nhung may van phai xoa de tra slot)
  const done = await Promise.all(gone.map(({ id, owner }) => onMachine(id, async () => {
    if (!keepsOwner(owner)) return destroy(id, "abandoned", now);
    const m = await getMachine(id); // loi mang -> bo qua lan nay (KHONG xoa nham may admin)
    return keeps(m) ? park(id, now) : destroy(id, "abandoned", now);
  }).then(() => id, () => null)));
  return done.filter(Boolean);
}

/**
 * ID may bi bo roi: detach qua DETACH_GRACE_MS ma khong co nhip tim moi, hoac nhip tim cu hon HEARTBEAT_STALE_MS.
 * Chi xet phien co last_seen (phien tao truoc khi co nhip tim -> giu nguyen). Loi Turso -> [] (khong xoa nham).
 */
async function abandonedIds(ids, now) {
  if (!ids.length) return [];
  const r = await sessions((c) => c.execute({
    sql: `SELECT machine_id, owner FROM cloud_phone_sessions WHERE stopped_at IS NULL AND last_seen IS NOT NULL
          AND machine_id IN (${ids.map(() => "?").join(",")})
          AND ((detached_at IS NOT NULL AND detached_at >= last_seen AND detached_at < ?) OR last_seen < ?)`,
    args: [...ids, now - DETACH_GRACE_MS, now - HEARTBEAT_STALE_MS],
  }));
  return (r?.rows || []).map((x) => ({ id: String(x.machine_id), owner: String(x.owner || "") }));
}

/** May admin duoc giu: mo lai phien (nhip tim / detach tinh tu bay gio) moi lan bat lai may. */
const reopenSession = (id, owner, now) => sessions((c) => c.execute({
  sql: `INSERT INTO cloud_phone_sessions (machine_id, owner, source, created_at, last_seen) VALUES (?, ?, 'keep', ?, ?)
        ON CONFLICT(machine_id) DO UPDATE SET stopped_at = NULL, stop_reason = NULL, detached_at = NULL, last_seen = excluded.last_seen`,
  args: [id, owner, now, now],
}));
export const recordSessionStop = (id, reason, now = Date.now()) => sessions((c) => c.execute({
  sql: "UPDATE cloud_phone_sessions SET stopped_at = ?, stop_reason = ? WHERE machine_id = ? AND stopped_at IS NULL",
  args: [now, String(reason || "").slice(0, 40), id],
}));

// ---------------------------------------------------------------------------- thu hoi
/** Thu hoi link stream (dong viewer ngay) roi XOA may. 404 / dang xoa -> coi nhu da xong. */
async function destroy(id, reason, now) {
  await ib(`/v1/machines/${encodeURIComponent(id)}/desktop/stream`, { method: "DELETE", timeoutMs: 6000 }).catch(() => null);
  let op = null;
  try {
    op = await ib(`/v1/machines/${encodeURIComponent(id)}`, { method: "DELETE", headers: { "X-Confirm-Delete": id }, timeoutMs: WRITE_TIMEOUT_MS });
  } catch (err) {
    if (!(err instanceof InstaBoxError && err.status === 404)) throw err;
  }
  await Promise.all([recordStop(id, now), recordSessionStop(id, reason, now)]);
  return op?.id || null;
}

/**
 * GIU may (admin): thu hoi link stream roi DUNG may - o dia giu nguyen, lan sau khoi dong lai dung du lieu cu.
 * May da dung / da mat -> khong lam gi. May dang co thao tac khac (vd. vua bam Bat may, InstaBox dang khoi dong):
 *  - waitMs > 0 (nguoi dung bam "Tat may"): cho thao tac do xong (toi da waitMs) roi tat -> khong de may chay ngam;
 *  - waitMs = 0 (don dep nen): bo qua lan nay, phien van mo -> lan doc trang thai sau thu lai.
 */
async function park(id, now, { waitMs = 0 } = {}) {
  await ib(`/v1/machines/${encodeURIComponent(id)}/desktop/stream`, { method: "DELETE", timeoutMs: 6000 }).catch(() => null);
  const deadline = Date.now() + waitMs;
  for (let round = 0; round < 3; round++) {
    let m;
    try {
      m = await getMachine(id);
    } catch (err) {
      if (err instanceof InstaBoxError && err.status === 404) {
        await Promise.all([recordStop(id, now), recordSessionStop(id, "gone", now)]);
        return { gone: true };
      }
      throw err;
    }
    const state = String(m?.state || "");
    if (["deleting", "deleted"].includes(state)) return { gone: true };
    if (SLEEPING.has(state) && !m?.operationId) {
      await recordSessionStop(id, "parked", now).catch(() => null);
      return { operationId: null };
    }
    if (m?.operationId || state !== "running") {
      // Dang co thao tac (khoi dong / dung...) -> cho no xong roi xem lai
      if (deadline - Date.now() < 3000) return { operationId: m?.operationId || null, pending: true };
      if (m?.operationId) await waitOperation(m.operationId, deadline).catch(() => null);
      else await new Promise((ok) => setTimeout(ok, 2000));
      continue;
    }
    try {
      const op = await ib(`/v1/machines/${encodeURIComponent(id)}/stop`, { method: "POST", body: {}, timeoutMs: WRITE_TIMEOUT_MS });
      await recordSessionStop(id, "parked", now).catch(() => null); // ngung theo doi nhip tim toi khi bat lai
      return { operationId: op?.id || null };
    } catch (err) {
      if (!(err instanceof InstaBoxError && err.code === "operation_conflict")) throw err;
      if (deadline - Date.now() < 3000) return { operationId: null, pending: true };
    }
  }
  return { operationId: null, pending: true };
}

/**
 * Thu hoi may Cloud: phien nguoi co ma qua thoi luong toi da ("expired") + phien bi bo roi (tab dong qua 45 giay / mat nhip tim,
 * "abandoned" - ca admin). Tra ID may da xoa. Khong nem loi.
 */
export async function reapExpired(machines, now = Date.now()) {
  const limit = maxMinutes() * 60_000;
  const alive = machines.filter((m) => isPhone(m) && !["deleting", "deleted"].includes(m.state));
  const expired = alive.filter((m) => ownerOf(m) !== "admin" && Number.isFinite(Date.parse(m.createdAt || "")) && now - Date.parse(m.createdAt) > limit);
  const gone = new Set(expired.map((m) => m.id));
  // May admin duoc giu: chi xet khi dang chay (da tat roi thi thoi), bi bo -> tat chu khong xoa
  const watch = alive.filter((m) => !gone.has(m.id) && !(keeps(m) && (SLEEPING.has(m.state) || m.operationId)));
  const left = new Set((await abandonedIds(watch.map((m) => m.id), now).catch(() => [])).map((x) => x.id));
  const jobs = [...expired.map((m) => [m, "expired"]), ...watch.filter((m) => left.has(m.id)).map((m) => [m, "abandoned"])];
  const done = await Promise.all(jobs.map(([m, why]) => withAccount(m.account ?? currentAccount(), () => (why === "abandoned" && keeps(m) ? park(m.id, now) : destroy(m.id, why, now)))
    .then(() => m.id, () => null)));
  return done.filter(Boolean);
}

/** Han dung phien (ISO) cua nguoi co ma: tao luc + thoi luong toi da. Admin: null (khong gioi han, chi theo goi InstaBox). */
const sessionEnds = (m, owner) => (owner === "admin" || !Number.isFinite(Date.parse(m?.createdAt || ""))
  ? null : new Date(Date.parse(m.createdAt) + maxMinutes() * 60_000).toISOString());

// ---------------------------------------------------------------------------- trang thai
const slimWin = (w) => (w ? { used: w.used, max: w.max, remaining: w.remaining } : null);

const holderOf = (m) => (m ? { ...slimMachine(m), phone: isPhone(m), owner: isPhone(m) ? (ownerOf(m) === "admin" ? "admin" : "code") : null } : null);

/** GET: han ngach (phut / gio / ngay UTC / may), phien cua toi, may co dang ban, nguon duoc chon, gioi han nguoi co ma. */
export async function phoneStatus(actor, now = Date.now()) {
  let quota = await poolQuota(now, isPhone);
  const reaped = await reapExpired(quota.machines, now);
  if (reaped.length) quota = await poolQuota(now, isPhone);
  const [sources, used] = await Promise.all([phoneSources(actor), actor.role === "code" ? usedToday(actor.owner, now) : null]);
  const mineAll = quota.machines.filter((m) => isPhone(m) && ownerOf(m) === actor.owner);
  const mineRaw = mineAll[0] || null;
  const slotFull = quota.slot?.max != null && quota.slot.used >= quota.slot.max;
  const busy = slotFull && !mineRaw;
  const limit = parallelLimit(actor);
  const daily = actor.role === "code" ? { used: used ?? null, max: vipDaily() } : null;
  return {
    configured: true,
    role: actor.role,
    quota: {
      tier: quota.tier,
      minute: slimWin(quota.minute),
      hour: slimWin(quota.hour),
      day: slimWin(quota.day),
      slot: quota.slot ? { used: quota.slot.used, max: quota.slot.max } : null,
      remaining: quota.remaining,
      canLaunch: quota.canLaunch,
      resetAt: quota.resetAt,
    },
    minRemaining: MIN_REMAINING,
    mine: mineRaw ? { sandboxId: mineRaw.id, state: mineRaw.state, endsAt: sessionEnds(mineRaw, actor.owner) } : null,
    // Moi phien dang giu cua toi (chay song song) + co mo them may duoc khong
    sessions: mineAll.map((m) => ({ sandboxId: m.id, state: m.state, kept: keeps(m), endsAt: sessionEnds(m, actor.owner) })),
    keep: actor.role === "admin" && adminKeep(), // admin: Tat may / dong tab chi dung may, du lieu con nguyen
    parallel: Number.isFinite(limit) ? limit : null,
    canAddMore: !slotFull && mineAll.length < limit,
    busy,
    // Admin thay may nao dang giu slot (de giai phong); nguoi co ma chi biet "dang ban"
    holder: busy && actor.role === "admin" ? holderOf(quota.machines[0]) : null,
    daily,
    maxMinutes: actor.role === "code" ? maxMinutes() : null,
    sources: sources.map(({ accounts: _a, ...src }) => src), // khong lo tai khoan nao chua snapshot
    accounts: actor.role === "admin" && quota.accounts.length > 1 ? quota.accounts.map((p) => ({ n: p.n, ok: Boolean(p.quota), slot: p.quota?.slot || null })) : undefined,
    checkedAt: new Date(now).toISOString(),
  };
}

// ---------------------------------------------------------------------------- khoi dong / ngat
/**
 * POST launch: { sandboxId? } -> ket noi lai / tiep tuc phien cua minh (khong ton luot);
 * khong co -> tao may moi tu `source` (mac dinh template android). Tra { iframeUrl, sandboxId, expiresAt, endsAt } | { pending, ... }.
 */
export async function launchPhone(actor, { sandboxId, source, lane = 0, screen } = {}, now = Date.now(), budgetMs = LAUNCH_BUDGET_MS) {
  const deadline = Date.now() + budgetMs;
  const match = (m) => canControl(actor, m);
  const up = async (id) => {
    const r = await bringUp(id, deadline, { match, denied: "not_owner", screen: screenOf(screen) });
    if (r.pending) return r;
    const m = await getMachine(id).catch(() => null);
    return { ...r, endsAt: sessionEnds(m, actor.role === "admin" ? "admin" : actor.owner) };
  };
  if (sandboxId !== undefined && sandboxId !== null && sandboxId !== "") {
    if (!validMachineId(sandboxId)) throw new InstaBoxError("", { code: "bad_request", status: 400 });
    // dang ket noi lai -> khong bi thu hoi giua chung (may admin duoc giu: mo lai phien da dong khi tat may)
    await (actor.role === "admin" && adminKeep() ? reopenSession(sandboxId, actor.owner, now) : touchSessions(actor, [sandboxId], now)).catch(() => null);
    return { sandboxId, ...(await onMachine(sandboxId, () => guarded(sandboxId, () => up(sandboxId)))) };
  }

  let pool = await poolQuota(now, isPhone);
  if ((await reapExpired(pool.machines, now)).length) pool = await poolQuota(now, isPhone);
  // Thu tu loi giu nhu ban 1 tai khoan: het luot -> phien cua minh dang mo -> het may
  const fullCode = actor.role === "admin" ? "slot_full" : "slot_busy";
  let account = null;
  let full = null;
  try {
    account = chooseAccount(pool, { fullCode, lane });
  } catch (err) {
    if (err?.code !== fullCode) throw err;
    full = err;
  }
  const mine = pool.machines.filter((m) => isPhone(m) && ownerOf(m) === actor.owner);
  if (mine.length >= parallelLimit(actor)) {
    throw Object.assign(new InstaBoxError("", { code: "phone_exists", status: 409 }), { sandboxId: mine[0].id, count: mine.length, max: parallelLimit(actor) });
  }
  if (full) throw full;
  if (actor.role === "code") {
    const used = await usedToday(actor.owner, now);
    if (used === null) throw new InstaBoxError("", { code: "ledger_unavailable", status: 503 });
    if (used >= vipDaily()) throw Object.assign(new InstaBoxError("", { code: "vip_daily", status: 429 }), { used, max: vipDaily() });
  }
  const src = await resolveSource(actor, source);
  if (src.accounts && !src.accounts.includes(account)) account = chooseAccount(pool, { fullCode, allowed: src.accounts, lane });
  const quota = pool.accounts.find((p) => p.n === account).quota;
  return withAccount(account, () => createPhone(actor, src, quota, now, deadline, up));
}

async function createPhone(actor, src, quota, now, deadline, up) {
  const body = { name: `phone-${now.toString(36)}`, failFast: true, vault: false, metadata: { ...TAG, owner: actor.owner } };
  if (src.snapshotId) body.snapshotId = src.snapshotId;
  else body.templateId = src.templateId;
  if (quota.tier && quota.tier !== "free") body.autoSuspendAfterSeconds = IDLE_SECONDS;
  const op = await ib("/v1/machines", { method: "POST", body, timeoutMs: WRITE_TIMEOUT_MS });
  const id = op?.machineId;
  if (!validMachineId(id)) throw new InstaBoxError("", { code: "invalid_response", status: 502 });
  await Promise.all([recordLaunch(id, src.label, now), recordSession(id, actor.owner, src.label, now)]);

  return { sandboxId: id, created: true, source: src.label, ...(await guarded(id, async () => {
    const r = await waitOperation(op.id, deadline);
    if (r.pending) return { pending: true, phase: "creating" };
    return up(id);
  })) };
}

/** POST stop: chu may (hoac admin) thu hoi link + xoa may. May admin duoc giu -> chi tat (tru khi wipe = xoa han). */
export async function stopPhone(actor, sandboxId, now = Date.now(), { wipe = false } = {}) {
  if (!validMachineId(sandboxId)) throw new InstaBoxError("", { code: "bad_request", status: 400 });
  return onMachine(sandboxId, () => stopPhoneHere(actor, sandboxId, now, wipe));
}

async function stopPhoneHere(actor, sandboxId, now, wipe) {
  let m;
  try {
    m = await getMachine(sandboxId);
  } catch (err) {
    if (err instanceof InstaBoxError && err.status === 404) {
      await Promise.all([recordStop(sandboxId, now), recordSessionStop(sandboxId, "gone", now)]);
      return { success: true, alreadyGone: true };
    }
    throw err;
  }
  if (!isPhone(m)) throw new InstaBoxError("", { code: "not_phone", status: 403 });
  if (!canControl(actor, m)) throw new InstaBoxError("", { code: "not_owner", status: 403 });
  if (["deleting", "deleted"].includes(m.state)) {
    await Promise.all([recordStop(sandboxId, now), recordSessionStop(sandboxId, "gone", now)]);
    return { success: true, alreadyGone: true };
  }
  if (keeps(m) && !wipe) {
    const r = await park(sandboxId, now, { waitMs: 35_000 });
    if (r.gone) return { success: true, alreadyGone: true };
    return { success: true, kept: true, pending: Boolean(r.pending), operationId: r.operationId };
  }
  const operationId = await destroy(sandboxId, actor.role === "admin" && ownerOf(m) !== "admin" ? "admin" : "user", now);
  return { success: true, operationId };
}

/** Xoa may phien nguoi co ma theo webhook (vd. bi tam dung vi ranh) - giai phong slot chung. Khong nem loi. */
export async function releaseFromWebhook(machine, reason, now = Date.now()) {
  if (!isPhone(machine) || ownerOf(machine) === "admin" || !validMachineId(machine.id)) return false;
  try {
    await onMachine(machine.id, () => destroy(machine.id, reason, now));
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------- loi -> HTTP
const MESSAGES = {
  phone_locked: () => "Cloud Android chỉ dành cho admin hoặc người có mã truy cập riêng. Điện thoại ảo trên trình duyệt vẫn dùng tự do.",
  phone_exists: (e) => (e.max > 1
    ? `Bạn đang giữ ${e.count}/${e.max} máy Cloud Android cùng lúc – ngắt bớt 1 máy trước khi mở thêm`
    : "Bạn đang có 1 phiên Cloud Android – bấm Kết nối lại hoặc Ngắt kết nối trước khi mở phiên mới"),
  slot_busy: () => "Tất cả máy Cloud Android đang có người dùng – thử lại sau ít phút",
  slot_full: (e) => `Đã đủ ${e.quota?.slot?.used}/${e.quota?.slot?.max} máy của gói – giải phóng máy đang giữ slot trước`,
  vip_daily: (e) => `Bạn đã dùng ${e.used}/${e.max} phiên Cloud Android hôm nay – reset 00:00 UTC (07:00 giờ VN)`,
  ledger_unavailable: () => "Không kiểm tra được lượt dùng (cơ sở dữ liệu lỗi) – thử lại sau",
  source_unknown: () => "Nguồn khởi tạo không hợp lệ hoặc chưa được admin cho phép",
  not_owner: () => "Phiên này không phải của bạn",
  not_phone: () => "Máy này không thuộc Điện thoại Cloud – không thao tác được ở đây",
  machine_gone: () => "Máy đã bị xóa (hết giờ / bị thu hồi) – mở phiên mới",
};
const STATUS = { phone_locked: 403, phone_exists: 409, slot_busy: 409, vip_daily: 429, ledger_unavailable: 503, source_unknown: 400, not_owner: 403, not_phone: 403 };

// Loi cau hinh phia server (khoa sai / thieu quyen / chua dat) -> nguoi co ma chi thay thong bao chung, admin thay chi tiet
const CONFIG_ERROR = /_key$|^missing_scope$|^permission_denied$|^not_configured$|^snapshot_invalid$|^stream_url_invalid$/;

export function phoneError(err, role = "code") {
  if (role !== "admin" && err instanceof InstaBoxError && CONFIG_ERROR.test(err.code)) {
    const safe = new InstaBoxError("", { code: "unavailable", status: 503 });
    if (err.sandboxId) safe.sandboxId = err.sandboxId;
    return emulatorError(safe, { messages: { ...MESSAGES, unavailable: () => "Cloud Android tạm thời không khả dụng – admin đã được báo, thử lại sau" }, status: { ...STATUS, unavailable: 503 } });
  }
  return emulatorError(err, { messages: MESSAGES, status: STATUS });
}
