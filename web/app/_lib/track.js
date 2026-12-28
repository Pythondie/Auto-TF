// Do luong phia trinh duyet (Monetization buoc 1): xep hang doi su kien, gui GOP 1 lo / vai giay toi /api/ev.
// Khong cookie, khong ma nguoi dung; ton trong Do Not Track / Global Privacy Control (bat -> khong gui gi).
// Server kiem lai moi su kien bang allowlist (lib/metrics) -> goi sai ten chi bi bo qua.
import { api } from "./api";

const FLUSH_MS = 3000;
const MAX_QUEUE = 20;
let queue = [];
let timer = null;
let bound = false;
// Chup query + referrer NGAY khi tai module (truoc khi Desktop viet lai URL bang replaceState -> mat utm_source)
const LANDING = typeof window === "undefined" ? { search: "", referrer: "" } : { search: window.location.search, referrer: document.referrer };

function optedOut() {
  if (typeof navigator === "undefined") return true;
  return navigator.globalPrivacyControl === true || navigator.doNotTrack === "1" || window.doNotTrack === "1";
}

export function flush() {
  if (timer) { clearTimeout(timer); timer = null; }
  if (!queue.length) return;
  const e = queue.slice(0, MAX_QUEUE);
  queue = [];
  api("/api/ev", { method: "POST", body: JSON.stringify({ e }), keepalive: true }).catch(() => { /* do luong khong bao gio bao loi */ });
}

function bind() {
  if (bound || typeof document === "undefined") return;
  bound = true;
  // Roi trang / chuyen tab / khoa man hinh -> gui ngay (keepalive: van gui khi trang dang dong)
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
  window.addEventListener("pagehide", flush);
}

/** Ghi 1 su kien: track("cta", "aiviet-premium"), track("use", "tienich:vang"), track("pv", "/gia-vang"). */
export function track(n, d, extra) {
  if (optedOut()) return;
  bind();
  queue.push({ n, ...(d ? { d } : {}), ...(extra || {}) });
  if (queue.length >= MAX_QUEUE) flush();
  else if (!timer) timer = setTimeout(flush, FLUSH_MS);
}

const once = new Set();
/** Nhu track nhung toi da 1 lan / lan tai trang cho moi cap (n, d) - vd. sao chep 4 dong STK chi tinh 1 lan bam. */
export function trackOnce(n, d) {
  const k = `${n}\u0000${d || ""}`;
  if (once.has(k)) return;
  once.add(k);
  track(n, d);
}

/** Luot vao: 1 lan / phien tab. Chi gui HOST cua trang gioi thieu + utm_source (khong gui URL day du). */
export function trackVisit() {
  if (optedOut()) return;
  try {
    if (sessionStorage.getItem("atf:visit")) return;
    sessionStorage.setItem("atf:visit", "1");
  } catch { /* che do rieng tu chan storage -> van dem 1 lan / lan tai */ }
  let ref = "";
  try { ref = LANDING.referrer ? new URL(LANDING.referrer).hostname : ""; } catch { /* bo qua */ }
  const utm = new URLSearchParams(LANDING.search).get("utm_source") || "";
  track("visit", "", { ref, utm: utm.slice(0, 30) });
}
