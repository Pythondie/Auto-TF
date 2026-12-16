/*
 * Ẩn danh – Website của Trọng Đại · bridge.js (world ISOLATED, document_start; Instagram / Facebook / TikTok).
 * Cầu nối giữa cài đặt trong popup (chrome.storage) và hook.js chạy trong trang:
 *  - gửi cấu hình bật / tắt cho hook.js (cả khi bạn đổi trong popup lúc đang mở trang);
 *  - mỗi lần hook.js chặn 1 yêu cầu "đã xem": tăng bộ đếm (lưu trên máy) + hiện thông báo nhỏ (nếu bật).
 * Không gửi gì ra ngoài.
 */
/* global chrome */
(function () {
  "use strict";
  var DEFAULTS = { igStory: true, fbStory: true, ttStory: true, ttStats: true, ttBgPlay: false, ttAudio: false, toast: true };
  var cfg = Object.assign({}, DEFAULTS);

  function push() {
    document.dispatchEvent(new CustomEvent("tdandanh:config", { detail: JSON.stringify({ igStory: cfg.igStory, fbStory: cfg.fbStory, ttStory: cfg.ttStory, ttStats: cfg.ttStats, ttBgPlay: cfg.ttBgPlay, ttAudio: cfg.ttAudio }) }));
  }

  chrome.storage.sync.get(DEFAULTS, function (v) {
    cfg = Object.assign({}, DEFAULTS, v);
    push();
  });
  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area !== "sync") return;
    Object.keys(changes).forEach(function (k) { if (k in DEFAULTS) cfg[k] = changes[k].newValue; });
    push();
  });
  document.addEventListener("tdandanh:ready", push);

  // tt-stats (thống kê lượt xem video) chặn âm thầm: mỗi video gửi 1 lần -> không đếm, không hiện thông báo
  var NAMES = { "ig-story": "story Instagram", "fb-story": "story Facebook", "tt-story": "story TikTok" };
  var lastToast = 0;

  function toast(text) {
    var now = Date.now();
    if (now - lastToast < 4000) return; // 1 story có thể gửi vài lần -> không hiện dồn
    lastToast = now;
    var el = document.createElement("div");
    el.setAttribute("role", "status");
    el.textContent = text;
    el.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;" +
      "background:#111;color:#fff;font:500 13px/1.4 system-ui,-apple-system,Segoe UI,sans-serif;padding:9px 14px;" +
      "border:1px solid rgba(255,255,255,.18);border-radius:999px;box-shadow:0 6px 24px rgba(0,0,0,.45);" +
      "opacity:0;transition:opacity .25s;pointer-events:none;max-width:90vw;text-align:center";
    (document.body || document.documentElement).appendChild(el);
    requestAnimationFrame(function () { el.style.opacity = "1"; });
    setTimeout(function () { el.style.opacity = "0"; }, 2600);
    setTimeout(function () { el.remove(); }, 3000);
  }

  document.addEventListener("tdandanh:blocked", function (e) {
    var rule = String(e.detail || "");
    if (!NAMES[rule]) return;
    chrome.storage.local.get({ count: 0 }, function (v) {
      chrome.storage.local.set({ count: (Number(v.count) || 0) + 1, lastAt: Date.now(), lastRule: rule });
    });
    if (cfg.toast) toast("🕵️ Ẩn danh: đã chặn báo “đã xem” " + NAMES[rule]);
  });
})();
