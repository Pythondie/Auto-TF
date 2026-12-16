/*
 * Ẩn danh – Website của Trọng Đại · background.js (service worker).
 * Chỉ làm 1 việc: khi nút "Tải video" trên TikTok không tải được trong trang, nhờ trình quản lý tải xuống của trình duyệt
 * lưu video (từ máy chủ video của TikTok, kèm cookie của trình duyệt; rules.json thêm Referer TikTok cần).
 * Chỉ nhận yêu cầu từ trang TikTok, chỉ tải từ tên miền TikTok. Không gửi dữ liệu đi đâu.
 */
/* global chrome */
"use strict";

var MEDIA_URL = /^https:\/\/(?:[a-z0-9-]+\.)*(?:tiktok\.com|tiktokcdn\.com|tiktokcdn-us\.com|tiktokv\.com)\//i;
var FROM_TIKTOK = /^https:\/\/(?:[a-z0-9-]+\.)*tiktok\.com\//i;
var watching = {};

function safeName(name) {
  var base = String(name || "tiktok.mp4").replace(/[^\w.@-]+/g, "_").replace(/^[._]+/, "").slice(0, 90) || "tiktok.mp4";
  if (!/\.mp4$/i.test(base)) base += ".mp4";
  return "TikTok/" + base;
}

chrome.runtime.onMessage.addListener(function (msg, sender, reply) {
  if (!msg || msg.type !== "tt-download") return false;
  var tab = sender && sender.tab;
  if (!tab || !FROM_TIKTOK.test(String(sender.url || tab.url || "")) || !MEDIA_URL.test(String(msg.url || ""))) {
    reply({ ok: false });
    return false;
  }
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
