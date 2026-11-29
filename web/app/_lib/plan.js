"use client";

// Goi hien tai (khach / thanh vien / VIP / admin) phia trinh duyet.
//  - Nguon su that la server (GET /api/me doc Turso). Trinh duyet chi luu BAN SAO (localStorage) de:
//    ap theme VIP ngay khi tai trang va noi gioi han luu tru cuc bo - khong goi API moi lan mo trang.
//  - Tinh nang tra phi that su (sao luu Cloud /api/me/vault) luon do server kiem tra VIP.
import { useSyncExternalStore } from "react";
import { FREE_LIMITS, VIP_LIMITS } from "@/lib/plans";
import { api } from "./api";
import { readStore, writeStore } from "./storage";

const KEY = "plan.v1";
const THEME_KEY = "theme.pref"; // "gold" | "classic"
const REFRESH_MS = 6 * 3_600_000; // thanh vien: kiem tra lai han VIP moi 6 gio

const GUEST = Object.freeze({ role: "guest", vip: false, until: null, at: 0, theme: "gold" });
let state = null;
const listeners = new Set();

function emit() {
  listeners.forEach((fn) => fn());
}

function sanitize(raw, theme) {
  if (!raw || typeof raw !== "object") return { ...GUEST, theme };
  const role = ["guest", "user", "vip", "admin"].includes(raw.role) ? raw.role : "guest";
  const until = Number(raw.until) || null;
  const vip = role === "admin" || (Boolean(raw.vip) && Boolean(until) && until > Date.now());
  return { role: vip || role !== "vip" ? role : "user", vip, until, at: Number(raw.at) || 0, theme };
}

function current() {
  if (state === null) {
    if (typeof window === "undefined") return GUEST;
    const theme = readStore(THEME_KEY, "gold") === "classic" ? "classic" : "gold";
    state = sanitize(readStore(KEY, null), theme);
  }
  return state;
}

/** Bat / tat class theme tren <html> (CSSOM, khong inline style -> hop CSP nonce). */
export function applyTheme() {
  if (typeof document === "undefined") return;
  const p = current();
  document.documentElement.classList.toggle("theme-gold", p.vip && p.theme === "gold");
}

/** Cap nhat ban sao tu phan hoi /api/me. */
export function setPlan(me) {
  const prev = current();
  state = sanitize({ role: me?.role, vip: me?.vip, until: me?.role === "admin" ? null : me?.user?.vipExpiresAt, at: Date.now() }, prev.theme);
  writeStore(KEY, { role: state.role, vip: state.vip, until: state.until, at: state.at });
  applyTheme();
  emit();
}

export function setThemePref(theme) {
  const p = current();
  state = { ...p, theme: theme === "classic" ? "classic" : "gold" };
  writeStore(THEME_KEY, state.theme);
  applyTheme();
  emit();
}

/** Goi /api/me (quyen + goi + yeu cau thanh toan gan nhat) va cap nhat ban sao. */
export async function refreshPlan() {
  const me = await api("/api/me");
  setPlan(me);
  return me;
}

/** Khi tai trang: ap theme tu ban sao; thanh vien da lau chua kiem tra -> hoi lai server (nen). */
export function bootPlan() {
  applyTheme();
  const p = current();
  if ((p.role === "user" || p.role === "vip") && Date.now() - p.at > REFRESH_MS) refreshPlan().catch(() => {});
}

export const isVipCached = () => current().vip;

/** Gioi han luu cuc bo cua bang (null = khong gioi han them). */
export function localLimit(table) {
  const caps = current().vip ? VIP_LIMITS : FREE_LIMITS;
  return caps[table] ?? null;
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function usePlan() {
  return useSyncExternalStore(subscribe, current, () => GUEST);
}
