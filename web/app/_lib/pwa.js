"use client";
// PWA phia trinh duyet: dang ky service worker, bat su kien "Cai dat ung dung", trang thai offline / bo nho.
import { trustedScriptURL } from "./trusted-types";
import { bumpAuthEpoch } from "./bfcache";
import { useSyncExternalStore } from "react";

let state = {
  supported: false, // trinh duyet ho tro service worker
  sw: "idle", // idle | registering | active | error | disabled
  canInstall: false, // co the hien hop thoai cai dat (Chrome / Edge / Android)
  installed: false, // dang chay o che do ung dung (standalone)
  ios: false, // Safari iOS: cai bang "Chia se -> Them vao MH chinh"
  online: true,
};
let deferredPrompt = null;
let started = false;
const listeners = new Set();
const SERVER_STATE = { ...state };

function update(patch) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Goi 1 lan (PwaBoot o layout - moi route). Chi dang ky service worker o ban production (dev de tranh cache code cu). */
export function initPwa() {
  if (started || typeof window === "undefined") return;
  started = true;
  const standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
  update({ supported: "serviceWorker" in navigator, installed: standalone, ios, online: navigator.onLine });

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // tu hien nut "Cai dat" thay cho thanh thong bao mac dinh
    deferredPrompt = e;
    update({ canInstall: true });
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    update({ canInstall: false, installed: true });
  });
  window.addEventListener("online", () => update({ online: true }));
  window.addEventListener("offline", () => update({ online: false }));

  if (!("serviceWorker" in navigator)) return;
  if (process.env.NODE_ENV !== "production") {
    update({ sw: "disabled" });
    return;
  }
  update({ sw: "registering" });
  const register = () => navigator.serviceWorker
    .register(trustedScriptURL("/sw.js"), { scope: "/" })
    .then((reg) => navigator.serviceWorker.ready.then(() => reg))
    .then((reg) => {
      update({ sw: "active" });
      // Lam nong cache: file JS/CSS/font trang nay da tai TRUOC khi SW kiem soat -> gui cho SW luu (offline ngay lan dau)
      const urls = performance.getEntriesByType("resource").map((e) => e.name)
        .filter((u) => u.startsWith(location.origin) && (u.includes("/_next/static/") || u.includes("/fonts/")));
      (reg.active || navigator.serviceWorker.controller)?.postMessage({ type: "warm", urls });
    })
    .catch(() => update({ sw: "error" }));
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}

/** Hien hop thoai cai dat cua trinh duyet. Tra "accepted" | "dismissed" | "unavailable". */
export async function promptInstall() {
  if (!deferredPrompt) return "unavailable";
  const ev = deferredPrompt;
  deferredPrompt = null;
  update({ canInstall: false });
  await ev.prompt();
  const choice = await ev.userChoice.catch(() => ({ outcome: "dismissed" }));
  return choice?.outcome || "dismissed";
}

/** Xoa bo nho dem offline (trang + file tinh da luu boi service worker). */
export async function clearOfflineCache() {
  if (typeof caches === "undefined") return 0;
  const keys = (await caches.keys()).filter((k) => k.startsWith("atf-"));
  await Promise.all(keys.map((k) => caches.delete(k)));
  return keys.length;
}

/** Dung luong trinh duyet dang dung cho trang nay (localStorage + IndexedDB + cache). */
export async function storageEstimate() {
  try {
    const { usage = 0, quota = 0 } = (await navigator.storage?.estimate?.()) || {};
    const persisted = (await navigator.storage?.persisted?.()) || false;
    return { usage, quota, persisted };
  } catch {
    return { usage: 0, quota: 0, persisted: false };
  }
}

/** Xin trinh duyet KHONG tu xoa du lieu (danh sach kenh, bookmark...) khi may het dung luong. */
export async function requestPersist() {
  try {
    return Boolean(await navigator.storage?.persist?.());
  } catch {
    return false;
  }
}

export function usePwa() {
  return useSyncExternalStore(subscribe, () => state, () => SERVER_STATE);
}

/** Dang xuat: bao Service Worker xoa trang HTML da luu offline (may dung chung khong lo du lieu tai khoan). */
export function purgePrivateCache() {
  bumpAuthEpoch(); // trang dang nam trong bfcache (tab khac / lich su) se tu tai lai khi khoi phuc
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: "logout" });
  } catch {
    /* khong co SW: khong co gi de xoa */
  }
}
