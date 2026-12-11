"use client";

// Goc Deal phia trinh duyet.
//  - meta { enabled, vipMode, count }: Goc Deal co hien tren Dock / man hinh chinh / bang lenh khong.
//    Trang chu server render san meta (doc Turso, toi da 150ms); khong co -> dung ban nho lan truoc (localStorage).
//  - Danh sach deal: luu ban sao + ETag trong localStorage. Mo lai trong 10 phut -> khong goi mang;
//    qua 10 phut -> GET co If-None-Match, du lieu khong doi -> 304 rong (gan nhu khong ton bang thong).
import { useSyncExternalStore } from "react";
import { CLIENT_HEADER, CLIENT_HEADER_VALUE } from "@/lib/site";
import { VIP_MODES, dealsVisible } from "@/lib/affiliate-rules";
import { readStore, writeStore } from "./storage";
import { usePlan } from "./plan";

const META_KEY = "deals.meta";
const LIST_KEY = "deals.v1";
export const FRESH_MS = 10 * 60_000;

let meta; // undefined = chua khoi tao; null = chua biet
const listeners = new Set();
const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

const cleanMeta = (m) => (m && typeof m === "object"
  ? { enabled: Boolean(m.enabled), vipMode: VIP_MODES.includes(m.vipMode) ? m.vipMode : "normal", count: Math.max(0, Number(m.count) || 0) }
  : null);

export function setDealsMeta(next) {
  const m = cleanMeta(next);
  if (m && meta && m.enabled === meta.enabled && m.vipMode === meta.vipMode && m.count === meta.count) return;
  meta = m;
  if (m) writeStore(META_KEY, m);
  listeners.forEach((fn) => fn());
}

/**
 * Goi 1 lan khi Desktop mount: uu tien meta server vua render. Khong co (Turso cham / trang con / instance lanh)
 * -> dung ban nho lan truoc ngay, roi luc trinh duyet ranh kiem tra lai bang loadDeals(): ban sao < 10 phut thi
 * khong goi mang, qua han thi GET co ETag (thuong 304 rong) -> khach moi van thay Goc Deal ma khong ton bang thong.
 */
export function initDealsMeta(serverMeta) {
  if (serverMeta) {
    setDealsMeta(serverMeta);
    return () => {};
  }
  snapshot();
  const run = () => { loadDeals().catch(() => { /* giu ban nho cu */ }); };
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(run, { timeout: 4000 });
    return () => window.cancelIdleCallback(id);
  }
  const t = setTimeout(run, 1500);
  return () => clearTimeout(t);
}

/** meta hien tai. Luc hydrate dung dung gia tri server (khong lech HTML). */
function snapshot() {
  // Trang con (khong co meta server): lan dau doc ban nho lan truoc
  if (meta === undefined) meta = cleanMeta(readStore(META_KEY, null));
  return meta;
}

export function useDealsMeta(serverMeta = null) {
  return useSyncExternalStore(subscribe, () => snapshot() ?? serverMeta ?? null, () => serverMeta ?? null);
}

/** true = an Goc Deal khoi Dock / man hinh chinh / bang lenh (tat, chua co deal, hoac thanh vien da duyet + che do "an"). */
export function useDealsHidden(serverMeta = null) {
  const m = useDealsMeta(serverMeta);
  const plan = usePlan();
  return !dealsVisible(m, plan.approved);
}

// ---------------------------------------------------------------------------- danh sach
export function readCachedDeals() {
  const c = readStore(LIST_KEY, null);
  return c && typeof c === "object" && c.data && Array.isArray(c.data.deals) ? c : null;
}

/**
 * Tai danh sach: { data, at, fromCache }. force=false + ban sao con moi -> tra ban sao, khong goi mang.
 * Loi mang / 5xx -> nem loi (kem ban sao cu neu co trong err.cached).
 */
const syncMeta = (d) => setDealsMeta({ enabled: d.enabled, vipMode: d.vipMode, count: d.deals.length });

export async function loadDeals({ force = false } = {}) {
  const cached = readCachedDeals();
  if (!force && cached && Date.now() - cached.at < FRESH_MS) {
    syncMeta(cached.data);
    return { ...cached, fromCache: true };
  }
  let res;
  try {
    res = await fetch("/api/affiliate", {
      credentials: "same-origin",
      cache: "no-store",
      headers: { [CLIENT_HEADER]: CLIENT_HEADER_VALUE, ...(cached?.etag ? { "If-None-Match": cached.etag } : {}) },
    });
  } catch (cause) {
    throw Object.assign(new Error("Mất kết nối – đang hiện bản đã lưu (nếu có)."), { cause, cached });
  }
  if (res.status === 304 && cached) {
    const next = { ...cached, at: Date.now() };
    writeStore(LIST_KEY, next);
    syncMeta(next.data);
    return { ...next, fromCache: false };
  }
  let data = {};
  try {
    data = await res.json();
  } catch { /* bo qua */ }
  if (!res.ok) {
    throw Object.assign(new Error(res.status === 429 ? "Quá nhiều yêu cầu – đợi một chút rồi thử lại." : data.error || `HTTP ${res.status}`), { status: res.status, cached });
  }
  const clean = {
    enabled: Boolean(data.enabled),
    vipMode: VIP_MODES.includes(data.vipMode) ? data.vipMode : "normal",
    deals: Array.isArray(data.deals) ? data.deals.slice(0, 60) : [],
  };
  const next = { data: clean, at: Date.now(), etag: res.headers.get("etag") || null };
  writeStore(LIST_KEY, next);
  syncMeta(clean);
  return { ...next, fromCache: false };
}
