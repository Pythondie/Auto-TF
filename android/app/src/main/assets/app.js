/*
 * Diejj134 (Android, Ẩn danh) · app.js – nạp NGAY SAU hook.js (cùng 1 đoạn mã, chạy trong trang trước mọi mã của Instagram /
 * Facebook / TikTok). Thay cho bridge.js của bản máy tính:
 *  - gửi cài đặt cho hook.js (ứng dụng thay chỗ đánh dấu ở dòng "var cfg" bằng JSON cài đặt hiện tại);
 *  - xem STORY ẩn danh -> thông báo nhỏ vài giây rồi tự biến mất. Tin nhắn, thống kê… chặn âm thầm.
 * Không đếm, không lưu, không gửi gì ra ngoài. Không có cầu nối JavaScript ↔ ứng dụng (trang không gọi được ứng dụng).
 */
(function () {
  "use strict";
  var cfg = __TD_CFG__;
  if (typeof window === "undefined" || window.__tdAnDanhApp) return;
  Object.defineProperty(window, "__tdAnDanhApp", { value: true });

  function push() {
    document.dispatchEvent(new CustomEvent("tdandanh:config", { detail: JSON.stringify(cfg) }));
  }
  push();
  document.addEventListener("tdandanh:ready", push);

  var STORY = { "ig-story": "story Instagram", "fb-story": "story Facebook", "tt-story": "story TikTok" };
  var SHOW_MS = 3000;
  var lastToast = 0;
  var current = null;

  function toast(text) {
    var now = Date.now();
    if (now - lastToast < SHOW_MS + 1000) return; // 1 story có thể gửi vài lần -> không hiện dồn
    lastToast = now;
    if (current) current.remove();
    var el = document.createElement("div");
    current = el;
    el.setAttribute("role", "status");
    el.setAttribute("data-td-toast", "");
    el.textContent = text;
    el.style.cssText = "position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483647;" +
      "background:#111;color:#fff;font:500 13px/1.4 system-ui,-apple-system,Roboto,sans-serif;padding:9px 14px;" +
      "border:1px solid rgba(255,255,255,.18);border-radius:999px;box-shadow:0 6px 24px rgba(0,0,0,.45);" +
      "opacity:0;transition:opacity .25s;pointer-events:none;max-width:92vw;text-align:center";
    (document.body || document.documentElement).appendChild(el);
    requestAnimationFrame(function () { el.style.opacity = "1"; });
    setTimeout(function () { el.style.opacity = "0"; }, SHOW_MS - 300);
    setTimeout(function () {
      el.remove();
      if (current === el) current = null;
    }, SHOW_MS);
  }

  document.addEventListener("tdandanh:blocked", function (e) {
    var name = STORY[String(e.detail || "")];
    if (name && cfg.toast !== false) toast("🕵️ Diejj134: đã chặn báo “đã xem” " + name);
  });
})();
