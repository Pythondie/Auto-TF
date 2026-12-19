/*
 * Diejj134 (Ẩn danh – Website của Trọng Đại) · bridge.js (world ISOLATED, document_start; Instagram / Facebook / TikTok).
 * Cầu nối giữa cài đặt trong popup (chrome.storage) và hook.js chạy trong trang:
 *  - gửi cấu hình bật / tắt cho hook.js (cả khi bạn đổi trong popup lúc đang mở trang);
 *  - khi hook.js chặn báo "đã xem" STORY: hiện thông báo nhỏ vài giây (nếu bật) rồi tự biến mất. Tin nhắn: âm thầm.
 * Ẩn danh đúng nghĩa: KHÔNG đếm, KHÔNG ghi lại đã chặn gì / lúc nào – chỉ nhớ cài đặt. Không gửi gì ra ngoài.
 */
/* global chrome */
(function () {
  "use strict";
  var DEFAULTS = {
    igStory: true, fbStory: true, ttStory: true, ttStats: true, ttBgPlay: false, ttAudio: false, toast: true,
    igDm: true, fbDm: true, dmShield: true, guardReact: true, cleanLinks: true, paused: false,
    fbReceiptsOff: false, fbNoAds: false, fbNoSuggest: false, fbNoRefresh: false,
  };
  var ANON = ["igStory", "fbStory", "ttStory", "ttStats", "igDm", "fbDm", "dmShield", "guardReact", "cleanLinks", "fbReceiptsOff"];
  // Tiện ích Facebook (không phải ẩn danh) -> "Tạm tắt" không ảnh hưởng
  var TOOLS = ["ttBgPlay", "ttAudio", "fbNoAds", "fbNoSuggest", "fbNoRefresh"];
  var cfg = Object.assign({}, DEFAULTS);

  // "Tạm tắt Ẩn danh" (popup / phím tắt Alt+Shift+A) -> gửi tất cả công tắc ẩn danh = tắt; công cụ TikTok giữ nguyên
  function push() {
    var out = {};
    TOOLS.forEach(function (k) { out[k] = cfg[k]; });
    ANON.forEach(function (k) { out[k] = cfg.paused ? false : cfg[k]; });
    document.dispatchEvent(new CustomEvent("tdandanh:config", { detail: JSON.stringify(out) }));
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

  // Chỉ hiện thông báo khi xem STORY ẩn danh (Instagram / Facebook / TikTok), mỗi lần vài giây rồi tự biến mất.
  // Tin nhắn Messenger / Instagram, thống kê lượt xem video, link sạch… chặn ÂM THẦM: không hiện gì
  // (thông báo dồn dập trên Messenger gây rối và làm trang giật).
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
    el.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;" +
      "background:#111;color:#fff;font:500 13px/1.4 system-ui,-apple-system,Segoe UI,sans-serif;padding:9px 14px;" +
      "border:1px solid rgba(255,255,255,.18);border-radius:999px;box-shadow:0 6px 24px rgba(0,0,0,.45);" +
      "opacity:0;transition:opacity .25s;pointer-events:none;max-width:90vw;text-align:center";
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
    if (name && cfg.toast !== false && !cfg.paused) toast("🕵️ Diejj134: đã chặn báo “đã xem” " + name);
  });
})();
