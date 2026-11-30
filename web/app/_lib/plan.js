"use client";

// Goi hien tai (khach / thanh vien / VIP / admin) phia trinh duyet.
//  - Nguon su that la server (GET /api/me doc Turso). Trinh duyet chi luu BAN SAO (localStorage) de:
//    ap theme VIP ngay khi tai trang va noi gioi han luu tru cuc bo - khong goi API moi lan mo trang.
//  - Tinh nang tra phi that su (sao luu Cloud /api/me/vault) luon do server kiem tra VIP.
import { useSyncExternalStore } from "react";
import { FREE_LIMITS, VIP_LIMITS } from "@/lib/plans";
import { CUSTOM_THEME_VARS, parseThemeConfig, themeVars } from "@/lib/theme";
import { api } from "./api";
import { readStore, writeStore } from "./storage";

const KEY = "plan.v1";
const THEME_KEY = "theme.pref"; // "gold" | "classic"
const REFRESH_MS = 6 * 3_600_000; // kiem tra lai quyen / han VIP moi 6 gio
const MEMBER_REFRESH_MS = 30 * 60_000; // thanh vien: 30 phut (VIP vua duoc duyet -> mo khoa nhanh)

const GUEST = Object.freeze({ role: "guest", vip: false, until: null, at: 0, theme: "gold", name: "", themeConfig: null });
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
  return {
    role: vip || role !== "vip" ? role : "user",
    vip,
    until,
    at: Number(raw.at) || 0,
    theme,
    name: typeof raw.name === "string" ? raw.name.slice(0, 64) : "",
    themeConfig: vip ? parseThemeConfig(raw.themeConfig) : null, // het VIP -> bo theme tuy bien
  };
}

function current() {
  if (state === null) {
    if (typeof window === "undefined") return GUEST;
    const theme = readStore(THEME_KEY, "gold") === "classic" ? "classic" : "gold";
    state = sanitize(readStore(KEY, null), theme);
  }
  return state;
}

/**
 * Ap theme len <html>: class "theme-gold" + bien CSS tuy bien cua VIP (--glass-bg, --glass-border, --glow-color).
 * Ghi qua CSSOM (classList / style.setProperty) - KHONG phai thuoc tinh style inline trong HTML -> hop CSP nonce.
 * `preview` (trang /settings/theme): ap tam cau hinh dang chinh, chua luu.
 */
export function applyTheme(preview) {
  if (typeof document === "undefined") return;
  const p = current();
  const root = document.documentElement;
  root.classList.toggle("theme-gold", p.vip && p.theme === "gold");
  // Mau kinh tuy bien cua VIP chi ap tren theme mac dinh (Tro Tan): 3 theme con lai co bang mau rieng
  // (vd. Co Tu nen giay sang) -> ghi de --glass-bg toi se lam vo theme.
  const siteTheme = root.dataset.theme || "tro-tan";
  const config = siteTheme !== "tro-tan" ? null : preview !== undefined ? preview : p.vip ? p.themeConfig : null;
  root.classList.toggle("theme-custom", Boolean(config));
  if (config) {
    for (const [k, v] of Object.entries(themeVars(config))) root.style.setProperty(k, v);
  } else {
    for (const k of CUSTOM_THEME_VARS) root.style.removeProperty(k);
  }
}

/** Luu ban sao theme tuy bien (sau khi POST /api/me/theme thanh cong) + ap ngay. */
export function setThemeConfig(config) {
  const p = current();
  state = { ...p, themeConfig: p.vip ? parseThemeConfig(config) : null };
  writeStore(KEY, { role: state.role, vip: state.vip, until: state.until, at: state.at, name: state.name, themeConfig: state.themeConfig });
  applyTheme();
  emit();
}

/** Cap nhat ban sao tu phan hoi /api/me. */
export function setPlan(me) {
  const prev = current();
  state = sanitize({
    role: me?.role,
    vip: me?.vip,
    until: me?.role === "admin" ? null : me?.user?.vipExpiresAt,
    at: Date.now(),
    name: me?.role === "admin" ? "Admin" : me?.user?.username || "",
    themeConfig: me?.user?.themeConfig || null,
  }, prev.theme);
  writeStore(KEY, { role: state.role, vip: state.vip, until: state.until, at: state.at, name: state.name, themeConfig: state.themeConfig });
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

/** Khi tai trang: ap theme tu ban sao; ban sao cu -> hoi lai server (nen, 1 request). */
let booted = false;
export function bootPlan() {
  applyTheme();
  if (booted) return;
  booted = true;
  const p = current();
  const maxAge = p.role === "user" || p.role === "vip" ? MEMBER_REFRESH_MS : REFRESH_MS;
  if (Date.now() - p.at > maxAge) refreshPlan().catch(() => {});
}

export const isVipCached = () => current().vip;

/** Ban sao goi hien tai (khong phai React) - dung cho kho du lieu. */
export const currentPlan = () => current();

/** Theo doi doi goi (vd. kho du lieu bat / tat dong bo Cloud cua VIP). Tra ham huy. */
export function onPlanChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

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
