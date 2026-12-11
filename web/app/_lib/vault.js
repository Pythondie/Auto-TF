"use client";

// Kho du lieu LOCAL-FIRST cho "Website cua Trong Dai", tach theo quyen:
//  - KHACH (chua nhap OTP): moi kenh / bookmark / lich su tu them CHI luu localStorage cua trinh duyet nay
//    (khong bao gio gui len server). Danh sach kenh / phim DUNG CHUNG doc tu GET /api/sync?scope=public
//    (Edge Cache s-maxage=30) - chi doc, khong sua / xoa duoc.
//  - ADMIN (cookie phien sau OTP Telegram): ban sao Turso. Thao tac ghi ap dung ngay + xep hang doi,
//    day len POST /api/sync (gom lo <= 200, debounce); dang nhap -> doc gop 1 lan GET /api/sync.
//  - THANH VIEN DA DUOC ADMIN DUYET (Telegram): van lam viec tren ban localStorage (nhanh, chay offline) NHUNG moi
//    thao tac duoc xep hang doi rieng va day len kho Cloud rieng cua tai khoan (POST /api/sync, server ghi user_vault).
//    Mo trang / vua duoc duyet -> doc ban Cloud (GET /api/sync) va gop: dung lai du lieu tren moi thiet bi.
//    Bi thu hoi -> server tra 403, du lieu van con tren may (che do khach).
//  - THANH VIEN CHO DUYET / KHACH: chi localStorage (/api/sync tra 403).
import { useSyncExternalStore } from "react";
import { MAX_OPS, TABLES, TABLE_NAMES, VaultError, cleanItem, parseBackup } from "@/lib/vault-schema";
import { api } from "./api";
import { currentPlan, localLimit, onPlanChange } from "./plan";
import { readStore, writeStore } from "./storage";

const DATA_KEY = "vault.data.v1"; // ban sao Turso (admin)
const QUEUE_KEY = "vault.queue.v1"; // thao tac admin chua day len
const LOCAL_KEY = "vault.local.v1"; // du lieu rieng cua khach (chi tren may nay)
const SHARED_KEY = "vault.shared.v1"; // danh sach dung chung (cache ban cong khai)
const VIP_QUEUE_KEY = "vault.vipqueue.v1"; // thao tac VIP chua day len kho Cloud rieng
const VIP_SEEDED_KEY = "vault.vipseeded.v1"; // da gop du lieu cuc bo len Cloud lan dau tren may nay
const FLUSH_DELAY = 600;
const SHARED_TTL = 30_000; // trung voi s-maxage=30 cua Edge Cache

const EMPTY_TABLES = Object.freeze({ media_items: [], browser_bookmarks: [], tool_history: [] });
const SERVER_STATUS = Object.freeze({
  loaded: false, authed: false, role: "guest", configured: null, syncing: false, lastSync: null,
  pending: 0, error: "", online: true, localCount: 0, sharedCount: 0,
  sharedReady: false, // da co danh sach dung chung (cache / tai xong / loi) -> UI biet khi nao het "dang tai"
  vipSync: false, vipSyncing: false, vipLastSync: null, vipPending: 0, vipError: "",
});

let cloud = EMPTY_TABLES;
let local = EMPTY_TABLES;
let shared = [];
let sharedAt = 0;
let view = EMPTY_TABLES;
let status = SERVER_STATUS;
let queue = [];
let vipQueue = [];
let vipFlushTimer = null;
let vipFlushing = null;
let vipSyncingPromise = null;
let loaded = false;
let flushTimer = null;
let flushing = null;
let sharedLoading = null;
const listeners = new Set();

function emit() {
  listeners.forEach((fn) => fn());
}

const countAll = (t) => TABLE_NAMES.reduce((n, name) => n + t[name].length, 0);

// Thu tu hien thi: media theo thoi gian them (cu -> moi), bookmark / lich su moi nhat truoc
const SORTERS = {
  media_items: (a, b) => a.created_at - b.created_at,
  browser_bookmarks: (a, b) => b.created_at - a.created_at,
  tool_history: (a, b) => b.created_at - a.created_at,
};

/** Bang hien thi theo quyen. Giu tham chieu cu khi khong doi (useSyncExternalStore khong render thua). */
let marked = { src: null, list: [] }; // ban danh dau "shared" (tao lai CHI khi danh sach dung chung doi)

function rebuildView() {
  let next;
  if (status.authed) next = cloud;
  else {
    if (marked.src !== shared) marked = { src: shared, list: shared.map((m) => ({ ...m, shared: true })) };
    const mine = new Set(local.media_items.map((m) => m.url));
    const media = [...marked.list.filter((m) => !mine.has(m.url)), ...local.media_items].sort(SORTERS.media_items);
    next = { media_items: media, browser_bookmarks: local.browser_bookmarks, tool_history: local.tool_history };
  }
  const merged = {};
  for (const name of TABLE_NAMES) {
    const a = view[name];
    const b = next[name];
    merged[name] = a === b || (a.length === b.length && a.every((x, i) => x === b[i])) ? a : b;
  }
  if (TABLE_NAMES.some((n) => merged[n] !== view[n])) view = merged;
}

function update(patch = {}) {
  status = { ...status, ...patch, pending: queue.length, vipPending: vipQueue.length, localCount: countAll(local), sharedCount: shared.length };
  rebuildView();
  emit();
}

function persist() {
  writeStore(DATA_KEY, { tables: cloud, lastSync: status.lastSync, configured: status.configured });
  writeStore(QUEUE_KEY, queue);
  writeStore(LOCAL_KEY, { tables: local });
  writeStore(VIP_QUEUE_KEY, vipQueue);
}

export function newId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID().replace(/-/g, "");
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

function applyOp(tables, op) {
  const list = tables[op.table];
  let next;
  if (op.op === "del") next = list.filter((x) => x.id !== op.id);
  else {
    const i = list.findIndex((x) => x.id === op.item.id);
    next = i >= 0 ? list.map((x, j) => (j === i ? op.item : x)) : [...list, op.item];
    next.sort(SORTERS[op.table]);
    const { limit } = TABLES[op.table];
    if (next.length > limit) next = op.table === "media_items" ? next.slice(-limit) : next.slice(0, limit);
  }
  return { ...tables, [op.table]: next };
}

function readTables(raw) {
  const t = { ...EMPTY_TABLES };
  if (raw?.tables) for (const n of TABLE_NAMES) if (Array.isArray(raw.tables[n])) t[n] = raw.tables[n];
  return t;
}

// ---------------------------------------------------------------------------- khoi dong
function migrateLegacy(tables) {
  // Du lieu cu (truoc khi co kho) -> chuyen 1 lan vao kho cuc bo
  if (readStore("vault.migrated", false)) return tables;
  const now = Date.now();
  const items = [];
  for (const [i, x] of (readStore("cinema.playlist", []) || []).entries()) {
    if (x?.url) items.push(["media_items", { id: newId(), kind: "movie", title: x.label || x.url, url: x.url, meta: {}, created_at: now - 10_000 + i, updated_at: now }]);
  }
  for (const [i, x] of (readStore("feed.items", []) || []).entries()) {
    if (x?.url) items.push(["media_items", { id: newId(), kind: "short", title: x.label || x.url, url: x.url, meta: {}, created_at: now - 5_000 + i, updated_at: now }]);
  }
  for (const x of readStore("calc.history", []) || []) {
    if (x?.expr) items.push(["tool_history", { id: newId(), tool: "calc", input: x.expr, output: String(x.out ?? ""), meta: { mode: x.mode }, created_at: x.at || now }]);
  }
  let t = tables;
  for (const [table, item] of items) {
    try {
      t = applyOp(t, { op: "put", table, item: cleanItem(table, item) });
    } catch { /* bo ban ghi hong */ }
  }
  writeStore("vault.migrated", true);
  return t;
}

/** Doc localStorage (goi 1 lan, sau khi mount). */
export function loadVault() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  const saved = readStore(DATA_KEY, null);
  const savedLocal = readStore(LOCAL_KEY, null);
  const savedShared = readStore(SHARED_KEY, null);
  queue = Array.isArray(readStore(QUEUE_KEY, [])) ? readStore(QUEUE_KEY, []) : [];
  vipQueue = Array.isArray(readStore(VIP_QUEUE_KEY, [])) ? readStore(VIP_QUEUE_KEY, []) : [];
  cloud = readTables(saved);
  if (savedLocal) local = readTables(savedLocal);
  else if (!saved?.lastSync) {
    // Ban truoc tron chung khach / admin: may CHUA TUNG dong bo Turso -> du lieu do la cua khach
    local = cloud;
    cloud = { ...EMPTY_TABLES };
    queue = [];
  }
  local = migrateLegacy(local);
  if (Array.isArray(savedShared?.items)) shared = savedShared.items;
  status = {
    ...SERVER_STATUS, loaded: true, configured: saved?.configured ?? null, lastSync: saved?.lastSync ?? null, online: navigator.onLine,
    sharedReady: Array.isArray(savedShared?.items) || Boolean(saved?.lastSync),
  };
  persist();
  update();
  window.addEventListener("online", () => {
    update({ online: true });
    if (status.authed) syncVault();
    else {
      refreshShared();
      if (status.vipSync) syncVip();
    }
  });
  window.addEventListener("offline", () => update({ online: false }));
  onPlanChange(applyPlan);
  applyPlan();
}

// ---------------------------------------------------------------------------- dong bo Cloud rieng (thanh vien da duyet)
// (ten bien / khoa localStorage "vip*" giu nguyen tu thoi goi VIP de khong mat hang doi cu)
const vipActive = () => !status.authed && currentPlan().role === "user" && currentPlan().approved;

/** Quyen thay doi (vua duoc duyet / bi thu hoi / dang xuat) -> bat / tat dong bo Cloud rieng. */
function applyPlan() {
  const on = vipActive();
  if (on === status.vipSync) return;
  update({ vipSync: on, vipError: "" });
  if (on) syncVip();
  else {
    clearTimeout(vipFlushTimer);
    writeStore(VIP_SEEDED_KEY, false); // lan duoc duyet sau: gop lai du lieu cuc bo
  }
}

async function flushVipQueue() {
  if (!status.vipSync || vipQueue.length === 0) return true;
  while (vipQueue.length) {
    const batch = vipQueue.slice(0, MAX_OPS);
    try {
      await api("/api/sync", { method: "POST", body: JSON.stringify({ ops: batch }) });
    } catch (err) {
      if (err.status === 400) {
        vipQueue = vipQueue.slice(batch.length);
        persist();
        update({ vipError: `Bỏ ${batch.length} thao tác không hợp lệ: ${err.message}` });
        continue;
      }
      if (err.status === 401 || err.status === 403) update({ vipSync: false }); // bi thu hoi / het phien -> giu tren may
      update({ vipError: err.message || "Mất kết nối – sẽ thử lại" });
      return false;
    }
    vipQueue = vipQueue.slice(batch.length);
    update({ vipError: "", vipLastSync: Date.now() });
    persist();
  }
  return true;
}

function scheduleVipFlush() {
  clearTimeout(vipFlushTimer);
  vipFlushTimer = setTimeout(() => {
    vipFlushing ??= flushVipQueue().finally(() => { vipFlushing = null; });
  }, FLUSH_DELAY);
}

const putOps = (tables) => TABLE_NAMES.flatMap((table) => tables[table].map((item) => ({ op: "put", table, item })));

/**
 * Thanh vien da duyet: day hang doi, doc kho Cloud rieng roi gop vao ban tren may.
 * Lan dau tren may nay: ban ghi chi co tren may (tao luc chua duyet) duoc day len Cloud.
 * Cac lan sau: Cloud la ban chuan (xoa o thiet bi khac -> cung bien mat o day).
 */
export function syncVip() {
  if (!status.vipSync) return Promise.resolve();
  vipSyncingPromise ??= (async () => {
    update({ vipSyncing: true });
    try {
      if (!(await (vipFlushing ?? flushVipQueue()))) return;
      const res = await api("/api/sync");
      if (res.scope !== "member" || !status.vipSync) return;
      const cloudTables = { ...EMPTY_TABLES, ...res.tables };
      if (!readStore(VIP_SEEDED_KEY, false)) {
        const known = new Set(TABLE_NAMES.flatMap((t) => cloudTables[t].map((x) => `${t}:${x.id}`)));
        const extra = putOps(local).filter((op) => !known.has(`${op.table}:${op.item.id}`));
        let merged = cloudTables;
        for (const op of extra) merged = applyOp(merged, op);
        local = merged;
        vipQueue.push(...extra);
        writeStore(VIP_SEEDED_KEY, true);
        persist();
        update({ vipError: "" });
        if (extra.length) await flushVipQueue();
      } else {
        let merged = cloudTables;
        for (const op of vipQueue) merged = applyOp(merged, op); // thao tac chua gui kip -> giu ban tren may
        local = merged;
        persist();
      }
      update({ vipLastSync: Date.now(), vipError: "" });
    } catch (err) {
      if (err.status === 401 || err.status === 403) update({ vipSync: false });
      update({ vipError: err.message || "Không đồng bộ được Cloud" });
    } finally {
      update({ vipSyncing: false });
      vipSyncingPromise = null;
    }
  })();
  return vipSyncingPromise;
}

// ---------------------------------------------------------------------------- dong bo (admin)
async function flushQueue() {
  const { authed, configured } = status;
  if (!authed || configured === false || queue.length === 0) return true;
  while (queue.length) {
    const batch = queue.slice(0, MAX_OPS);
    try {
      await api("/api/sync", { method: "POST", body: JSON.stringify({ ops: batch }) });
    } catch (err) {
      if (err.status === 400) {
        // Lo du lieu bi server tu choi (hiem: client da kiem tra truoc) -> bo de khong ket hang doi mai mai
        queue = queue.slice(batch.length);
        persist();
        update({ error: `Bỏ ${batch.length} thao tác không hợp lệ: ${err.message}` });
        continue;
      }
      if (err.status === 401) update({ authed: false, role: "guest" }); // phien admin het han -> giu hang doi
      update({ error: err.message || "Mất kết nối – sẽ thử lại" });
      return false;
    }
    queue = queue.slice(batch.length);
    update({ error: "", lastSync: Date.now() });
    persist();
  }
  return true;
}

function scheduleFlush() {
  clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushing ??= flushQueue().finally(() => { flushing = null; });
  }, FLUSH_DELAY);
}

/** Admin: day hang doi roi doc gop toan bo du lieu tu Turso (1 request). */
export async function syncVault() {
  if (!status.authed || status.syncing) return;
  update({ syncing: true });
  try {
    await (flushing ?? flushQueue());
    const res = await api("/api/sync");
    if (!res.configured) {
      update({ configured: false, syncing: false, error: "" });
      persist();
      return;
    }
    let tables = { ...EMPTY_TABLES, ...res.tables };
    for (const op of queue) tables = applyOp(tables, op); // thao tac chua day kip -> giu ban cuc bo
    cloud = tables;
    update({ configured: true, syncing: false, lastSync: res.syncedAt || Date.now(), error: "", sharedReady: true });
    persist();
  } catch (err) {
    if (err.status === 401) update({ authed: false, role: "guest" });
    update({ syncing: false, error: err.message || "Không đồng bộ được", sharedReady: true });
  }
}

/** Khach: doc danh sach kenh / phim dung chung (Edge Cache 30 giay). Loi -> giu ban cache cu. */
export async function refreshShared({ force = false } = {}) {
  if (typeof window === "undefined") return;
  if (!force && Date.now() - sharedAt < SHARED_TTL) return;
  sharedLoading ??= (async () => {
    try {
      const res = await api("/api/sync?scope=public");
      shared = Array.isArray(res.tables?.media_items) ? res.tables.media_items : [];
      sharedAt = Date.now();
      writeStore(SHARED_KEY, { items: shared, at: sharedAt });
      update(status.authed ? {} : { configured: res.configured !== false, error: "" });
    } catch (err) {
      if (!status.authed) update({ error: err.message || "Không tải được danh sách dùng chung" });
    } finally {
      sharedLoading = null;
      if (!status.sharedReady) update({ sharedReady: true });
    }
  })();
  await sharedLoading;
}

/** Goi khi quyen thay doi (Desktop theo doi /api/session). */
export function setVaultAuth(authed) {
  loadVault();
  if (status.authed === authed) {
    if (!authed) refreshShared();
    return;
  }
  update({ authed, role: authed ? "admin" : "guest", error: "" });
  if (authed) syncVault();
  else refreshShared();
  applyPlan(); // admin <-> thanh vien: chi 1 che do dong bo Cloud tai 1 thoi diem
}

/** Dang xuat: xoa ban sao Turso tren may (rieng tu), giu thao tac chua gui cho lan dang nhap sau. */
export function forgetCloud() {
  loadVault();
  cloud = { ...EMPTY_TABLES };
  writeStore(VIP_SEEDED_KEY, false);
  update({ authed: false, role: "guest", lastSync: null, error: "" });
  persist();
  refreshShared({ force: true });
}

// ---------------------------------------------------------------------------- ghi
const LIMIT_LABELS = { media_items: "phim / kênh", browser_bookmarks: "bookmark" };

/** Chan THEM MOI khi da cham gioi han cua kho (sua / xoa van duoc). */
function overLocalLimit(op) {
  if (op.op !== "put" || !LIMIT_LABELS[op.table]) return false;
  const cap = localLimit(op.table);
  const list = local[op.table];
  return cap !== null && list.length >= cap && !list.some((x) => x.id === op.item.id);
}

function limitError(table) {
  return new VaultError(
    `Đã đạt giới hạn ${localLimit(table)} ${LIMIT_LABELS[table]} – xoá bớt mục cũ để lưu thêm.`,
  );
}

function writeOp(op) {
  if (status.authed) {
    queue.push(op);
    cloud = applyOp(cloud, op);
    update();
    persist();
    scheduleFlush();
  } else {
    if (overLocalLimit(op)) throw limitError(op.table);
    local = applyOp(local, op); // khach / thanh vien: chi tren trinh duyet nay
    if (status.vipSync) {
      vipQueue.push(op); // thanh vien da duyet: kem day len kho Cloud rieng
      scheduleVipFlush();
    }
    update();
    persist();
  }
}

/** Them / sua 1 ban ghi (ap dung ngay). Admin: dong bo Turso nen. Khach: chi localStorage. Nem VaultError neu sai. */
export function putItem(table, item) {
  loadVault();
  const now = Date.now();
  const { shared: _s, ...rest } = item;
  const clean = cleanItem(table, { id: newId(), created_at: now, updated_at: now, ...rest });
  writeOp({ op: "put", table, item: clean });
  return clean;
}

export function removeItem(table, id) {
  loadVault();
  if (!status.authed && !local[table].some((x) => x.id === id)) {
    if (shared.some((x) => x.id === id)) throw new VaultError("Mục dùng chung – chỉ admin xóa được");
    return;
  }
  if (status.authed) {
    // Ban ghi chua kip day len -> bo luon thao tac put trong hang doi thay vi gui ca put lan del
    queue = queue.filter((q) => !(q.op === "put" && q.table === table && q.item.id === id));
  }
  writeOp({ op: "del", table, id });
}

export function clearTable(table, predicate = () => true) {
  const src = status.authed ? cloud : local;
  for (const x of src[table].filter(predicate)) removeItem(table, x.id);
}

/** Admin: dua du lieu da luu luc la khach (tren may nay) len Turso - chi khi bam nut. */
export function pushLocalToCloud() {
  loadVault();
  if (!status.authed) throw new VaultError("Cần đăng nhập admin");
  let moved = 0;
  for (const name of TABLE_NAMES) {
    for (const item of local[name]) {
      const op = { op: "put", table: name, item };
      queue.push(op);
      cloud = applyOp(cloud, op);
      moved += 1;
    }
  }
  local = { ...EMPTY_TABLES };
  update();
  persist();
  scheduleFlush();
  return moved;
}

// ---------------------------------------------------------------------------- sao luu
export function exportVault() {
  return {
    app: "tocvinhuni",
    version: 1,
    scope: status.authed ? "admin" : "guest",
    exportedAt: new Date().toISOString(),
    tables: status.authed ? cloud : local,
  };
}

/** Nhap file JSON vao kho hien tai (admin -> Turso, khach -> may nay): gop theo id, bo qua ban ghi loi. */
export function importVault(text) {
  loadVault();
  let parsed;
  try {
    parsed = parseBackup(text);
  } catch (err) {
    throw new VaultError(err instanceof SyntaxError ? "File không phải JSON hợp lệ" : err.message);
  }
  let added = 0;
  let limited = 0;
  for (const name of TABLE_NAMES) {
    for (const item of parsed.tables[name]) {
      const op = { op: "put", table: name, item };
      if (status.authed) {
        cloud = applyOp(cloud, op);
        queue.push(op);
      } else if (overLocalLimit(op)) {
        limited += 1; // vuot gioi han goi mien phi -> bo qua
        continue;
      } else local = applyOp(local, op);
      added += 1;
    }
  }
  update();
  persist();
  if (status.authed) scheduleFlush();
  return { added, skipped: parsed.skipped, limited };
}

// ---------------------------------------------------------------------------- hooks
function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Bang du lieu dang hien (admin: Turso; khach: dung chung + cua minh). Tham chieu on dinh toi khi bang doi. */
export function useTable(name) {
  return useSyncExternalStore(subscribe, () => view[name], () => EMPTY_TABLES[name]);
}

export function useVaultStatus() {
  return useSyncExternalStore(subscribe, () => status, () => SERVER_STATUS);
}
