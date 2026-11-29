"use client";

// Kho du lieu LOCAL-FIRST cho "Toc vinhuni":
//  - Moi thao tac ghi ap dung NGAY vao bo nho + localStorage (chay ca khi offline / chua dang nhap / chua co Turso)
//  - Thao tac duoc xep hang doi va day len Turso qua POST /api/sync (gom lo, debounce) khi co the
//  - Khi dang nhap: day hang doi -> doc gop 1 lan GET /api/sync -> cache xuong localStorage
import { useSyncExternalStore } from "react";
import { MAX_OPS, TABLES, TABLE_NAMES, VaultError, cleanItem, parseBackup } from "@/lib/vault-schema";
import { api } from "./api";
import { readStore, writeStore } from "./storage";

const DATA_KEY = "vault.data.v1";
const QUEUE_KEY = "vault.queue.v1";
const FLUSH_DELAY = 600;

const EMPTY_TABLES = Object.freeze({ media_items: [], browser_bookmarks: [], tool_history: [] });
const SERVER_STATE = Object.freeze({
  tables: EMPTY_TABLES,
  status: Object.freeze({ loaded: false, authed: false, configured: null, syncing: false, lastSync: null, pending: 0, error: "", online: true }),
});

let state = SERVER_STATE;
let queue = [];
let loaded = false;
let flushTimer = null;
let flushing = null;
const listeners = new Set();

function emit() {
  listeners.forEach((fn) => fn());
}
function setStatus(patch) {
  state = { ...state, status: { ...state.status, ...patch, pending: queue.length } };
  emit();
}
function setTables(tables) {
  state = { ...state, tables, status: { ...state.status, pending: queue.length } };
  emit();
}
function persist() {
  writeStore(DATA_KEY, { tables: state.tables, lastSync: state.status.lastSync, configured: state.status.configured });
  writeStore(QUEUE_KEY, queue);
}

export function newId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID().replace(/-/g, "");
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

// Thu tu hien thi: media theo thoi gian them (cu -> moi), bookmark / lich su moi nhat truoc
const SORTERS = {
  media_items: (a, b) => a.created_at - b.created_at,
  browser_bookmarks: (a, b) => b.created_at - a.created_at,
  tool_history: (a, b) => b.created_at - a.created_at,
};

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

// ---------------------------------------------------------------------------- khoi dong
function migrateLegacy(tables) {
  // Du lieu cu (truoc khi co kho) -> chuyen 1 lan vao kho + hang doi dong bo
  if (readStore("vault.migrated", false)) return tables;
  const ops = [];
  const now = Date.now();
  for (const [i, x] of (readStore("cinema.playlist", []) || []).entries()) {
    if (x?.url) ops.push({ op: "put", table: "media_items", item: { id: newId(), kind: "movie", title: x.label || x.url, url: x.url, meta: {}, created_at: now - 10_000 + i, updated_at: now } });
  }
  for (const [i, x] of (readStore("feed.items", []) || []).entries()) {
    if (x?.url) ops.push({ op: "put", table: "media_items", item: { id: newId(), kind: "short", title: x.label || x.url, url: x.url, meta: {}, created_at: now - 5_000 + i, updated_at: now } });
  }
  for (const x of readStore("calc.history", []) || []) {
    if (x?.expr) ops.push({ op: "put", table: "tool_history", item: { id: newId(), tool: "calc", input: x.expr, output: String(x.out ?? ""), meta: { mode: x.mode }, created_at: x.at || now } });
  }
  let t = tables;
  for (const op of ops) {
    try {
      const clean = { ...op, item: cleanItem(op.table, op.item) };
      t = applyOp(t, clean);
      queue.push(clean);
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
  queue = Array.isArray(readStore(QUEUE_KEY, [])) ? readStore(QUEUE_KEY, []) : [];
  let tables = { ...EMPTY_TABLES };
  if (saved?.tables) for (const n of TABLE_NAMES) if (Array.isArray(saved.tables[n])) tables[n] = saved.tables[n];
  tables = migrateLegacy(tables);
  state = {
    tables,
    status: {
      ...SERVER_STATE.status, loaded: true, configured: saved?.configured ?? null, lastSync: saved?.lastSync ?? null,
      pending: queue.length, online: navigator.onLine,
    },
  };
  persist();
  emit();
  window.addEventListener("online", () => { setStatus({ online: true }); syncVault(); });
  window.addEventListener("offline", () => setStatus({ online: false }));
}

// ---------------------------------------------------------------------------- dong bo
async function flushQueue() {
  const { authed, configured } = state.status;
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
        setStatus({ error: `Bỏ ${batch.length} thao tác không hợp lệ: ${err.message}` });
        continue;
      }
      if (err.status === 401) setStatus({ authed: false });
      setStatus({ error: err.message || "Mất kết nối – sẽ thử lại" });
      return false;
    }
    queue = queue.slice(batch.length);
    setStatus({ error: "", lastSync: Date.now() });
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

/** Day hang doi roi doc gop toan bo du lieu tu Turso (1 request). */
export async function syncVault() {
  if (!state.status.authed || state.status.syncing) return;
  setStatus({ syncing: true });
  try {
    await (flushing ?? flushQueue());
    const res = await api("/api/sync");
    if (!res.configured) {
      setStatus({ configured: false, syncing: false, error: "" });
      persist();
      return;
    }
    let tables = { ...EMPTY_TABLES, ...res.tables };
    for (const op of queue) tables = applyOp(tables, op); // thao tac chua day kip -> giu ban cuc bo
    setTables(tables);
    setStatus({ configured: true, syncing: false, lastSync: res.syncedAt || Date.now(), error: "" });
    persist();
  } catch (err) {
    if (err.status === 401) setStatus({ authed: false });
    setStatus({ syncing: false, error: err.message || "Không đồng bộ được" });
  }
}

/** Goi khi trang thai dang nhap thay doi. */
export function setVaultAuth(authed) {
  loadVault();
  if (state.status.authed === authed) return;
  setStatus({ authed });
  if (authed) syncVault();
}

// ---------------------------------------------------------------------------- ghi
/** Them / sua 1 ban ghi (ap dung ngay, dong bo nen). Nem VaultError neu du lieu sai. */
export function putItem(table, item) {
  loadVault();
  const now = Date.now();
  const clean = cleanItem(table, { id: newId(), created_at: now, updated_at: now, ...item });
  const op = { op: "put", table, item: clean };
  queue.push(op);
  setTables(applyOp(state.tables, op));
  persist();
  scheduleFlush();
  return clean;
}

export function removeItem(table, id) {
  loadVault();
  const op = { op: "del", table, id };
  // Ban ghi chua kip day len -> bo luon thao tac put trong hang doi thay vi gui ca put lan del
  queue = queue.filter((q) => !(q.op === "put" && q.table === table && q.item.id === id));
  queue.push(op);
  setTables(applyOp(state.tables, op));
  persist();
  scheduleFlush();
}

export function clearTable(table, predicate = () => true) {
  for (const x of state.tables[table].filter(predicate)) removeItem(table, x.id);
}

// ---------------------------------------------------------------------------- sao luu
export function exportVault() {
  return {
    app: "tocvinhuni",
    version: 1,
    exportedAt: new Date().toISOString(),
    tables: state.tables,
  };
}

/** Nhap file JSON: gop theo id (ban ghi trung id duoc ghi de), bo qua ban ghi loi. */
export function importVault(text) {
  loadVault();
  let parsed;
  try {
    parsed = parseBackup(text);
  } catch (err) {
    throw new VaultError(err instanceof SyntaxError ? "File không phải JSON hợp lệ" : err.message);
  }
  let tables = state.tables;
  let added = 0;
  for (const name of TABLE_NAMES) {
    for (const item of parsed.tables[name]) {
      const op = { op: "put", table: name, item };
      tables = applyOp(tables, op);
      queue.push(op);
      added += 1;
    }
  }
  setTables(tables);
  persist();
  scheduleFlush();
  return { added, skipped: parsed.skipped };
}

// ---------------------------------------------------------------------------- hooks
function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Bang du lieu (tham chieu on dinh toi khi bang doi). */
export function useTable(name) {
  return useSyncExternalStore(subscribe, () => state.tables[name], () => EMPTY_TABLES[name]);
}

export function useVaultStatus() {
  return useSyncExternalStore(subscribe, () => state.status, () => SERVER_STATE.status);
}
