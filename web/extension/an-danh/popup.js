/* Ẩn danh – popup: công tắc tổng (tạm tắt), bật / tắt từng loại, bộ đếm + lần chặn gần nhất theo loại (lưu trên máy). */
/* global chrome */
(function () {
  "use strict";
  var DEFAULTS = {
    igStory: true, fbStory: true, ttStory: true, ttStats: true, ttDownload: true, ttBgPlay: false, ttAudio: false, toast: true,
    igDm: false, fbDm: false, guardReact: true, cleanLinks: true, blockTrackers: false, ttButtons: false,
  };
  var KEYS = Object.keys(DEFAULTS);
  var $ = function (id) { return document.getElementById(id); };

  $("ver").textContent = "v" + chrome.runtime.getManifest().version;
  var home = chrome.runtime.getManifest().homepage_url;
  if (home) {
    $("guide").href = home;
    $("lookup").href = new URL(home).origin + "/mang-xa-hoi";
  }

  // Công tắc tổng: tạm tắt / bật lại (cùng phím tắt Alt+Shift+A)
  function master(paused) {
    $("anonOn").checked = !paused;
    $("masterText").textContent = paused ? "Ẩn danh đang TẠM TẮT" : "Ẩn danh đang BẬT";
    $("anonOn").closest(".master").classList.toggle("off", !!paused);
  }
  chrome.storage.sync.get({ paused: false }, function (v) { master(v.paused === true); });
  $("anonOn").addEventListener("change", function () { chrome.storage.sync.set({ paused: !$("anonOn").checked }); });
  chrome.storage.onChanged.addListener(function (c, area) { if (area === "sync" && c.paused) master(c.paused.newValue === true); });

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

  // Tab TikTok đang mở -> nút Tải video / Công cụ ngay trong popup (không chèn nút nổi lên trang)
  var ttTab = null;
  function ttSend(action, cb) {
    if (!ttTab) return;
    chrome.tabs.sendMessage(ttTab.id, { type: "tt-ui", action: action }, function (res) {
      if (chrome.runtime.lastError || !res) {
        $("ttInfo").textContent = "Tải lại (F5) tab TikTok để dùng tiện ích.";
        $("ttDl").disabled = true;
        $("ttTools").disabled = true;
        return;
      }
      if (cb) cb(res);
    });
  }
  function ttState(res) {
    $("ttInfo").textContent = res.video
      ? "Đang xem: " + (res.author ? "@" + res.author : "video") + (res.desc ? " · " + res.desc : "")
      : res.profile ? "Trang cá nhân @" + res.profile : "Chưa thấy video trên màn hình";
    $("ttDl").disabled = !(res.video && res.canDownload);
    $("ttDl").title = res.canDownload ? "" : "Đang tắt “nút Tải video” bên dưới";
    $("ttAnon").hidden = !(res.profile && home);
    $("ttAnon").textContent = "🕵️ Xem ẩn danh @" + res.profile;
    $("ttAnon").dataset.handle = res.profile || "";
  }
  chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
    var t = tabs && tabs[0];
    if (!t || !/^https:\/\/www\.tiktok\.com\//.test(String(t.url || ""))) return;
    ttTab = t;
    $("tt").hidden = false;
    ttSend("state", ttState);
  });
  $("ttDl").addEventListener("click", function () {
    ttSend("download", function () { $("ttMsg").textContent = "Đang tải… xem thông báo ở góc trang TikTok."; });
  });
  $("ttTools").addEventListener("click", function () {
    ttSend("tools", function () { window.close(); });
  });
  $("ttAnon").addEventListener("click", function () {
    var h = $("ttAnon").dataset.handle;
    if (h && home) chrome.tabs.create({ url: new URL(home).origin + "/mang-xa-hoi?tiktok=" + encodeURIComponent(h) });
  });

  var TIME = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
  var NAMES = { "ig-story": "story Instagram", "fb-story": "story Facebook", "tt-story": "story TikTok", "ig-msg": "tin nhắn Instagram", "fb-msg": "tin nhắn Messenger" };
  var REL = typeof Intl.RelativeTimeFormat === "function" ? new Intl.RelativeTimeFormat("vi", { numeric: "auto" }) : null;
  function ago(t) {
    var s = Math.round((t - Date.now()) / 1000);
    if (!REL) return TIME.format(new Date(t));
    if (s > -60) return REL.format(s, "second");
    if (s > -3600) return REL.format(Math.round(s / 60), "minute");
    if (s > -86400) return REL.format(Math.round(s / 3600), "hour");
    return REL.format(Math.round(s / 86400), "day");
  }
  function render(v) {
    // Lần chặn gần nhất theo từng loại -> biết loại nào đang chạy thật
    var list = $("byRule");
    list.textContent = "";
    var by = v.byRule && typeof v.byRule === "object" ? v.byRule : {};
    Object.keys(NAMES).forEach(function (k) {
      if (!by[k]) return;
      var li = document.createElement("li");
      var a = document.createElement("span");
      a.textContent = NAMES[k];
      var b = document.createElement("span");
      b.textContent = ago(by[k]);
      li.appendChild(a);
      li.appendChild(b);
      list.appendChild(li);
    });
    var leaks = Number(v.leaks) || 0;
    $("leaks").hidden = !leaks;
    $("leaks").textContent = leaks ? "⚠️ " + leaks + " lần báo “đã xem” tin nhắn đi kèm việc khác nên không chặn được." : "";
    $("count").textContent = (Number(v.count) || 0).toLocaleString("vi-VN");
    $("last").textContent = v.lastAt ? "Gần nhất: " + (NAMES[v.lastRule] || "story") + " lúc " + TIME.format(new Date(v.lastAt)) : "Chưa chặn lần nào – mở 1 story để thử.";
  }
  function watch(v) {
    var T = window.TDTT;
    if (!T) return;
    $("watch").textContent = T.fmtDuration((v.ttWatch || {})[T.dayKey(new Date())] || 0);
  }
  chrome.storage.local.get({ count: 0, lastAt: 0, lastRule: "", byRule: {}, leaks: 0 }, render);
  chrome.storage.local.get({ ttWatch: {} }, watch);
  chrome.storage.onChanged.addListener(function (_c, area) {
    if (area !== "local") return;
    chrome.storage.local.get({ count: 0, lastAt: 0, lastRule: "", byRule: {}, leaks: 0 }, render);
    chrome.storage.local.get({ ttWatch: {} }, watch);
  });
  $("reset").addEventListener("click", function () {
    chrome.storage.local.set({ count: 0, lastAt: 0, lastRule: "", byRule: {}, leaks: 0 });
  });
})();
