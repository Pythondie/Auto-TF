/*
 * Diejj134 (Ẩn danh – Website của Trọng Đại) · background.js (service worker).
 *  1. "tt-download": khi nút tải trên TikTok không tải được trong trang, nhờ trình quản lý tải xuống của trình duyệt lưu file
 *     (video / nhạc / ảnh từ máy chủ của TikTok, kèm cookie của trình duyệt; rules.json thêm Referer TikTok cần).
 *  2. "tt-fetch-text": đọc file phụ đề của video (máy chủ TikTok) để đổi sang .srt.
 *  3. Tự dừng TikTok khi tab khác phát tiếng (chỉ biết tab nào "đang phát tiếng", không đọc nội dung / địa chỉ tab khác).
 *  4. Phím tắt Alt+Shift+A tạm tắt / bật lại Ẩn danh; Alt+Shift+T mở bảng công cụ TikTok (biểu tượng hiện "TẮT"); bật / tắt bộ chặn theo dõi (trackers.json).
 *  5. Threads: lưu video (nút ⬇); Zalo Web: chặn báo "đã xem" / "đang soạn tin" / "đã nhận" bằng luật DNR (bật sẵn đã xem +
 *     đang soạn; quyền "declarativeNetRequest" chặn được mà KHÔNG cần quyền đọc trang Zalo).
 * Chỉ nhận yêu cầu từ đúng trang (TikTok / Threads), chỉ tải từ máy chủ media của chính trang đó. Không gửi dữ liệu đi đâu.
 */
/* global chrome */
"use strict";

var MEDIA_URL = /^https:\/\/(?:[a-z0-9-]+\.)*(?:tiktok\.com|tiktokcdn\.com|tiktokcdn-us\.com|tiktokv\.com)\//i;
var FROM_TIKTOK = /^https:\/\/(?:[a-z0-9-]+\.)*tiktok\.com\//i;
var EXT = /\.(mp4|mp3|m4a|jpe?g|png|webp)$/i;
var watching = {};

function safeName(name) {
  var base = String(name || "tiktok.mp4").replace(/[^\w.@-]+/g, "_").replace(/^[._]+/, "").slice(0, 90) || "tiktok.mp4";
  if (!EXT.test(base)) base += ".mp4";
  return "TikTok/" + base;
}

function fromTikTok(sender) {
  var tab = sender && sender.tab;
  return !!tab && FROM_TIKTOK.test(String(sender.url || tab.url || ""));
}

chrome.runtime.onMessage.addListener(function (msg, sender, reply) {
  if (msg && msg.type === "th-download") return threadsDownload(msg, sender, reply);
  if (!msg || (msg.type !== "tt-download" && msg.type !== "tt-fetch-text")) return false;
  if (!fromTikTok(sender) || !MEDIA_URL.test(String(msg.url || ""))) {
    reply({ ok: false });
    return false;
  }
  if (msg.type === "tt-fetch-text") {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 20000);
    fetch(msg.url, { credentials: "include", signal: ctrl.signal })
      .then(function (res) {
        if (!res.ok) throw new Error("http");
        return res.text();
      })
      .then(function (text) { reply({ ok: true, text: text.slice(0, 2e6) }); })
      .catch(function () { reply({ ok: false }); })
      .finally(function () { clearTimeout(timer); });
    return true;
  }
  var tab = sender.tab;
  chrome.downloads.download({ url: msg.url, filename: safeName(msg.filename), conflictAction: "uniquify", saveAs: false }, function (id) {
    if (chrome.runtime.lastError || typeof id !== "number") {
      reply({ ok: false });
      return;
    }
    watching[id] = tab.id;
    reply({ ok: true });
  });
  return true; // trả lời bất đồng bộ
});

chrome.downloads.onChanged.addListener(function (delta) {
  var tabId = watching[delta.id];
  if (tabId === undefined || !delta.state) return;
  if (delta.state.current === "interrupted") {
    chrome.tabs.sendMessage(tabId, { type: "tt-download-failed" }, function () { return chrome.runtime.lastError; });
  }
  if (delta.state.current !== "in_progress") delete watching[delta.id];
});

// ------------------------------------------------------------------ Threads: lưu video (nút ⬇ của social.js)
// Chỉ nhận từ trang Threads, chỉ tải từ máy chủ media của Meta (cdninstagram.com / fbcdn.net), luôn lưu đuôi .mp4.
var META_MEDIA = /^https:\/\/(?:[a-z0-9-]+\.)*(?:cdninstagram\.com|fbcdn\.net)\//i;
var FROM_THREADS = /^https:\/\/(?:[a-z0-9-]+\.)*threads\.(?:com|net)\//i;

function threadsDownload(msg, sender, reply) {
  var tab = sender && sender.tab;
  if (!tab || !FROM_THREADS.test(String(sender.url || tab.url || "")) || !META_MEDIA.test(String(msg.url || ""))) {
    reply({ ok: false });
    return false;
  }
  var d = new Date();
  var stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0") + "_" +
    String(d.getHours()).padStart(2, "0") + String(d.getMinutes()).padStart(2, "0") + String(d.getSeconds()).padStart(2, "0");
  chrome.downloads.download({ url: msg.url, filename: "Threads/threads_" + stamp + ".mp4", conflictAction: "uniquify", saveAs: false }, function (id) {
    reply({ ok: !chrome.runtime.lastError && typeof id === "number" });
  });
  return true;
}

// ------------------------------------------------------------------ Zalo Web: không báo "đã xem" / "đang soạn tin" / "đã nhận"
// Đường dẫn API thật của Zalo Web (máy chủ tt-chat*-wpa.chat.zalo.me / *.zaloapp.com, đối chiếu mã mở ZaDark + zca-js 11/2026):
// /api/message|group/seenv2, /typing, /deliveredv2, /api/e2ee/pc/t/message/delivered. Luật tạm thời (session), đặt lại mỗi lần
// khởi động. Chỉ chặn yêu cầu do chính trang chat.zalo.me gửi.
var ZALO_DEFAULTS = { zaloSeen: true, zaloTyping: true, zaloDelivered: false };
var ZALO_RULES = [
  { key: "zaloSeen", id: 9101, urlFilter: "||chat.zalo.me/api/message/seenv2" },
  { key: "zaloSeen", id: 9103, urlFilter: "||chat.zalo.me/api/group/seenv2" },
  { key: "zaloSeen", id: 9104, urlFilter: "||zaloapp.com/api/message/seenv2" },
  { key: "zaloSeen", id: 9105, urlFilter: "||zaloapp.com/api/group/seenv2" },
  { key: "zaloTyping", id: 9102, urlFilter: "||chat.zalo.me/api/message/typing" },
  { key: "zaloTyping", id: 9106, urlFilter: "||chat.zalo.me/api/group/typing" },
  { key: "zaloTyping", id: 9107, urlFilter: "||zaloapp.com/api/message/typing" },
  { key: "zaloTyping", id: 9108, urlFilter: "||zaloapp.com/api/group/typing" },
  { key: "zaloDelivered", id: 9109, urlFilter: "||chat.zalo.me/api/message/deliveredv2" },
  { key: "zaloDelivered", id: 9110, urlFilter: "||chat.zalo.me/api/group/deliveredv2" },
  { key: "zaloDelivered", id: 9111, urlFilter: "||chat.zalo.me/api/e2ee/pc/t/message/delivered" },
  { key: "zaloDelivered", id: 9112, urlFilter: "||zaloapp.com/api/message/deliveredv2" },
  { key: "zaloDelivered", id: 9113, urlFilter: "||zaloapp.com/api/group/deliveredv2" },
  { key: "zaloDelivered", id: 9114, urlFilter: "||zaloapp.com/api/e2ee/pc/t/message/delivered" },
];

/** Luật DNR theo cài đặt (hàm thuần – có kiểm thử). Thiếu = mặc định; đang tạm tắt -> không chặn gì. */
function zaloRules(v) {
  if (!v || v.paused === true) return [];
  var on = function (k) { return k in v ? v[k] === true : ZALO_DEFAULTS[k] === true; };
  return ZALO_RULES.filter(function (r) { return on(r.key); }).map(function (r) {
    return {
      id: r.id, priority: 1, action: { type: "block" },
      condition: { urlFilter: r.urlFilter, initiatorDomains: ["chat.zalo.me"], resourceTypes: ["xmlhttprequest", "ping", "other"] },
    };
  });
}

function syncZalo() {
  var dnr = chrome.declarativeNetRequest;
  if (!dnr || !dnr.updateSessionRules) return;
  chrome.storage.sync.get(Object.assign({ paused: false }, ZALO_DEFAULTS), function (v) {
    if (chrome.runtime.lastError) return;
    dnr.updateSessionRules({
      removeRuleIds: ZALO_RULES.map(function (r) { return r.id; }),
      addRules: zaloRules(v),
    }, function () { return chrome.runtime.lastError; });
  });
}

// ------------------------------------------------------------------ tự dừng khi tab khác phát tiếng
// Không cần quyền "tabs": chỉ dùng cờ audible; địa chỉ chỉ thấy được ở tab TikTok (quyền máy chủ tiktok.com).
var lastOther = null;

function checkAudio() {
  chrome.tabs.query({ audible: true }, function (tabs) {
    if (chrome.runtime.lastError || !Array.isArray(tabs)) return;
    var other = tabs.some(function (t) { return !FROM_TIKTOK.test(String(t.url || "")); });
    if (other === lastOther) return;
    lastOther = other;
    chrome.tabs.query({ url: "https://www.tiktok.com/*" }, function (tt) {
      if (chrome.runtime.lastError || !Array.isArray(tt)) return;
      tt.forEach(function (t) {
        chrome.tabs.sendMessage(t.id, { type: "tt-other-audio", playing: other }, function () { return chrome.runtime.lastError; });
      });
    });
  });
}

if (chrome.tabs && chrome.tabs.onUpdated && chrome.tabs.onRemoved) {
  chrome.tabs.onUpdated.addListener(function (_id, change) {
    if (change && "audible" in change) checkAudio();
  });
  chrome.tabs.onRemoved.addListener(checkAudio);
}

// ------------------------------------------------------------------ tạm tắt (phím tắt Alt+Shift+A) + chặn theo dõi
// Biểu tượng hiện chữ "TẮT" khi đang tạm tắt -> luôn biết mình có đang ẩn danh hay không.
function syncState() {
  chrome.storage.sync.get({ paused: false, blockTrackers: false }, function (v) {
    if (chrome.runtime.lastError) return;
    if (chrome.action && chrome.action.setBadgeText) {
      chrome.action.setBadgeText({ text: v.paused ? "TẮT" : "" });
      if (chrome.action.setBadgeBackgroundColor) chrome.action.setBadgeBackgroundColor({ color: "#b91c1c" });
    }
    var dnr = chrome.declarativeNetRequest;
    if (dnr && dnr.updateEnabledRulesets) {
      var on = v.blockTrackers === true && v.paused !== true;
      dnr.updateEnabledRulesets(on ? { enableRulesetIds: ["trackers"] } : { disableRulesetIds: ["trackers"] }, function () { return chrome.runtime.lastError; });
    }
  });
}

// ------------------------------------------------------------------ không lưu dấu vết
// Bản cũ (≤ 1.3.1) từng lưu bộ đếm / lần chặn gần nhất / thời gian + lịch sử xem TikTok trong chrome.storage.local.
// Bản này không lưu gì vào local nữa -> xoá sạch dữ liệu cũ mỗi lần trình duyệt / tiện ích khởi động.
// Cài đặt (chrome.storage.sync) giữ nguyên, chỉ bỏ 2 cài đặt cũ của bộ đếm thời gian.
function wipeTraces() {
  if (!chrome.storage) return;
  if (chrome.storage.local && chrome.storage.local.clear) chrome.storage.local.clear(function () { return chrome.runtime.lastError; });
  if (chrome.storage.sync) {
    chrome.storage.sync.get({ tt: null }, function (v) {
      if (chrome.runtime.lastError || !v || !v.tt || typeof v.tt !== "object") return;
      if (!("timer" in v.tt) && !("limitMin" in v.tt)) return;
      var tt = Object.assign({}, v.tt);
      delete tt.timer;
      delete tt.limitMin;
      chrome.storage.sync.set({ tt: tt });
    });
  }
}
wipeTraces();

if (chrome.storage && chrome.storage.onChanged) {
  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area === "sync" && (changes.paused || changes.blockTrackers)) syncState();
    if (area === "sync" && (changes.paused || changes.zaloSeen || changes.zaloTyping || changes.zaloDelivered)) syncZalo();
  });
  if (chrome.runtime.onStartup) chrome.runtime.onStartup.addListener(function () { syncState(); syncZalo(); });
  if (chrome.runtime.onInstalled) chrome.runtime.onInstalled.addListener(function () { syncState(); syncZalo(); });
}
syncZalo(); // luật session mất khi service worker khởi động lại sau khi trình duyệt mở lại -> đặt lại mỗi lần

if (chrome.commands && chrome.commands.onCommand) {
  chrome.commands.onCommand.addListener(function (cmd) {
    if (cmd === "tt-tools") {
      // tab TikTok đang mở -> mở / đóng bảng công cụ ngay trong trang
      chrome.tabs.query({ active: true, currentWindow: true, url: "https://www.tiktok.com/*" }, function (tabs) {
        if (chrome.runtime.lastError || !tabs || !tabs[0]) return;
        chrome.tabs.sendMessage(tabs[0].id, { type: "tt-ui", action: "toggle-tools" }, function () { return chrome.runtime.lastError; });
      });
      return;
    }
    if (cmd !== "toggle-anon") return;
    chrome.storage.sync.get({ paused: false }, function (v) { chrome.storage.sync.set({ paused: !v.paused }); });
  });
}
