"use client";

// Quyen hien tai (khach / thanh vien cho duyet / thanh vien da duyet / admin) phia trinh duyet.
//  - Moi tinh nang mo cho tat ca. Rieng luu du lieu len Cloud (dong bo, sao luu, theme tuy bien) can tai khoan
//    Telegram DA DUOC ADMIN DUYET.
//  - Nguon su that la server (GET /api/me doc Turso). Trinh duyet chi luu BAN SAO (localStorage) de ap theme
//    ngay khi tai trang va bat / tat dong bo - khong goi API moi lan mo trang. Server luon kiem tra lai.
import { useSyncExternalStore } from "react";
import { LOCAL_LIMITS } from "@/lib/plans";
import { CUSTOM_THEME_VARS, parseThemeConfig, themeVars } from "@/lib/theme";
import { api } from "./api";
import { readStore, writeStore } from "./storage";

const KEY = "plan.v1";
const REFRESH_MS = 6 * 3_600_000; // kiem tra lai quyen moi 6 gio
const PENDING_REFRESH_MS = 5 * 60_000; // dang cho duyet: 5 phut (admin vua duyet -> mo dong bo nhanh)
const MEMBER_REFRESH_MS = 30 * 60_000; // thanh vien da duyet: 30 phut (bi thu hoi -> tat dong bo)

const STATUSES = ["pending", "approved", "rejected"];
const GUEST = Object.freeze({ role: "guest", status: "", approved: false, at: 0, name: "", themeConfig: null });
let state = null;
const listeners = new Set();

function emit() {
  listeners.forEach((fn) => fn());
}

function sanitize(raw) {
  if (!raw || typeof raw !== "object") return { ...GUEST };
  // ban sao cu (thoi VIP) -> role "vip" thanh "user", trang thai cho duyet lai (server se tra trang thai that)
  const role = ["guest", "user", "admin"].includes(raw.role) ? raw.role : raw.role === "vip" ? "user" : "guest";
  const status = role === "user" ? (STATUSES.includes(raw.status) ? raw.status : "pending") : "";
  const approved = role === "admin" || (role === "user" && status === "approved");
  return {
    role,
    status,
    approved,
    at: Number(raw.at) || 0,
    name: typeof raw.name === "string" ? raw.name.slice(0, 64) : "",
    themeConfig: parseThemeConfig(raw.themeConfig), // theme tuy bien: ai cung dung duoc (luu tai trinh duyet)
  };
}

function persist() {
  writeStore(KEY, { role: state.role, status: state.status, at: state.at, name: state.name, themeConfig: state.themeConfig });
}

function current() {
  if (state === null) {
    if (typeof window === "undefined") return GUEST;
    state = sanitize(readStore(KEY, null));
  }
  return state;
}

/**
 * Ap theme len <html>: bien CSS tuy bien cua thanh vien (--glass-bg, --glass-border, --glow-color).
 * Ghi qua CSSOM (classList / style.setProperty) - KHONG phai thuoc tinh style inline trong HTML -> hop CSP nonce.
 * `preview` (trang /settings/theme): ap tam cau hinh dang chinh, chua luu.
 */
export function applyTheme(preview) {
  if (typeof document === "undefined") return;
  const p = current();
  const root = document.documentElement;
  root.classList.remove("theme-gold"); // theme "Hoang kim" da bo - don class con sot tu phien cu
  // Mau kinh tuy bien chi ap tren theme mac dinh (Tro Tan): 3 theme con lai co bang mau rieng
  // (vd. Co Tu nen giay sang) -> ghi de --glass-bg toi se lam vo theme.
  const siteTheme = root.dataset.theme || "pha-le";
  const config = siteTheme !== "tro-tan" ? null : preview !== undefined ? preview : p.themeConfig;
  root.classList.toggle("theme-custom", Boolean(config));
  if (config) {
    for (const [k, v] of Object.entries(themeVars(config))) root.style.setProperty(k, v);
  } else {
    for (const k of CUSTOM_THEME_VARS) root.style.removeProperty(k);
  }
}

/** Luu theme tuy bien tren trinh duyet (thanh vien da duyet: sau khi POST /api/me/theme thanh cong) + ap ngay. */
export function setThemeConfig(config) {
  const p = current();
  state = { ...p, themeConfig: parseThemeConfig(config) };
  persist();
  applyTheme();
  emit();
}

/** Cap nhat ban sao tu phan hoi /api/me. */
export function setPlan(me) {
  state = sanitize({
    role: me?.role,
    status: me?.user?.status,
    at: Date.now(),
    name: me?.role === "admin" ? "Admin" : me?.user?.username || "",
    // thanh vien da duyet: theme theo tai khoan (Cloud); con lai giu theme da luu tren trinh duyet
    themeConfig: me?.user?.status === "approved" ? me.user.themeConfig || null : current().themeConfig,
  });
  persist();
  applyTheme();
  emit();
}

/** Goi /api/me (quyen + trang thai duyet) va cap nhat ban sao. */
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
  const maxAge = p.role !== "user" ? REFRESH_MS : p.status === "pending" ? PENDING_REFRESH_MS : MEMBER_REFRESH_MS;
  if (Date.now() - p.at > maxAge) refreshPlan().catch(() => {});
}

/** Ban sao goi hien tai (khong phai React) - dung cho kho du lieu. */
export const currentPlan = () => current();

/** Theo doi doi quyen (vd. kho du lieu bat / tat dong bo Cloud khi duoc duyet / thu hoi). Tra ham huy. */
export function onPlanChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Gioi han luu cuc bo cua bang (null = khong gioi han them) - nhu nhau cho moi nguoi. */
export function localLimit(table) {
  return LOCAL_LIMITS[table] ?? null;
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function usePlan() {
  return useSyncExternalStore(subscribe, current, () => GUEST);
}
