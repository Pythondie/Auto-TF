"use client";

// Dang ky / huy thong bao day "Que sang" 07:00 (Web Push qua service worker /sw.js + /api/push).
import { api } from "./api";

export function pushSupport() {
  if (typeof window === "undefined") return { ok: false, reason: "" };
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || typeof Notification === "undefined") {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    return { ok: false, reason: ios ? "Trên iPhone: bấm Chia sẻ → Thêm vào MH chính, mở web từ biểu tượng đó rồi bật lại." : "Trình duyệt này không hỗ trợ thông báo đẩy." };
  }
  return { ok: true, reason: "" };
}

const keyBytes = (b64u) => {
  const s = atob(b64u.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64u.length + 3) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

async function registration() {
  const reg = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, rej) => setTimeout(() => rej(new Error("Service worker chưa sẵn sàng – tải lại trang rồi thử lại.")), 8000)),
  ]);
  return reg;
}

/** Dang ky hien tai (null neu chua bat). */
export async function currentSubscription() {
  if (!pushSupport().ok) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    return (await reg?.pushManager.getSubscription()) || null;
  } catch {
    return null;
  }
}

/** Bat: xin quyen -> dang ky voi khoa VAPID cua may chu -> gui len /api/push. prefs: { chi, menh }. */
export async function enablePush(prefs = {}, { test = false } = {}) {
  const sup = pushSupport();
  if (!sup.ok) throw new Error(sup.reason);
  const perm = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
  if (perm !== "granted") throw new Error("Bạn đã chặn thông báo – bật lại trong cài đặt trang của trình duyệt.");
  const info = await api("/api/push");
  if (!info.enabled || !info.publicKey) throw new Error("Máy chủ chưa bật thông báo đẩy.");
  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  const want = info.publicKey;
  // Khoa may chu doi -> dang ky cu khong dung duoc nua
  if (sub && sub.options?.applicationServerKey) {
    const have = btoa(String.fromCharCode(...new Uint8Array(sub.options.applicationServerKey))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    if (have !== want) { await sub.unsubscribe().catch(() => {}); sub = null; }
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(want) });
  await api("/api/push", { method: "POST", body: JSON.stringify({ subscription: sub.toJSON(), prefs, test }) });
  return sub;
}

export async function disablePush() {
  const sub = await currentSubscription();
  if (!sub) return;
  const { endpoint } = sub;
  await sub.unsubscribe().catch(() => {});
  await api("/api/push", { method: "DELETE", body: JSON.stringify({ endpoint }) }).catch(() => {});
}
