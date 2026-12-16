/* Ẩn danh – popup: bật / tắt từng loại, bộ đếm số lần đã chặn (lưu trên máy). */
/* global chrome */
(function () {
  "use strict";
  var DEFAULTS = { igStory: true, fbStory: true, ttStory: true, ttStats: true, ttDownload: true, ttBgPlay: false, ttAudio: false, toast: true };
  var KEYS = Object.keys(DEFAULTS);
  var $ = function (id) { return document.getElementById(id); };

  $("ver").textContent = "v" + chrome.runtime.getManifest().version;
  var home = chrome.runtime.getManifest().homepage_url;
  if (home) {
    $("guide").href = home;
    $("lookup").href = new URL(home).origin + "/mang-xa-hoi";
  }

  chrome.storage.sync.get(DEFAULTS, function (v) {
    KEYS.forEach(function (k) {
      var el = $(k);
      el.checked = DEFAULTS[k] ? v[k] !== false : v[k] === true;
      el.addEventListener("change", function () {
        var patch = {};
        patch[k] = el.checked;
        chrome.storage.sync.set(patch);
      });
    });
  });

  var TIME = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
  var NAMES = { "ig-story": "story Instagram", "fb-story": "story Facebook", "tt-story": "story TikTok" };
  function render(v) {
    $("count").textContent = (Number(v.count) || 0).toLocaleString("vi-VN");
    $("last").textContent = v.lastAt ? "Gần nhất: " + (NAMES[v.lastRule] || "story") + " lúc " + TIME.format(new Date(v.lastAt)) : "Chưa chặn lần nào – mở 1 story để thử.";
  }
  function watch(v) {
    var T = window.TDTT;
    if (!T) return;
    $("watch").textContent = T.fmtDuration((v.ttWatch || {})[T.dayKey(new Date())] || 0);
  }
  chrome.storage.local.get({ count: 0, lastAt: 0, lastRule: "" }, render);
  chrome.storage.local.get({ ttWatch: {} }, watch);
  chrome.storage.onChanged.addListener(function (_c, area) {
    if (area !== "local") return;
    chrome.storage.local.get({ count: 0, lastAt: 0, lastRule: "" }, render);
    chrome.storage.local.get({ ttWatch: {} }, watch);
  });
  $("reset").addEventListener("click", function () {
    chrome.storage.local.set({ count: 0, lastAt: 0, lastRule: "" });
  });
})();
