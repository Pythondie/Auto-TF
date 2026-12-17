/* Diejj134 (Ẩn danh) – popup: công tắc tổng (tạm tắt), bật / tắt từng loại, điều khiển TikTok. Không đếm, không ghi lại gì – chỉ nhớ cài đặt. */
/* global chrome */
(function () {
  "use strict";
  var DEFAULTS = {
    igStory: true, fbStory: true, ttStory: true, ttStats: true, ttDownload: true, ttBgPlay: false, ttAudio: false, toast: true,
    igDm: false, fbDm: false, guardReact: true, cleanLinks: true, blockTrackers: false, ttButtons: false,
    fbReceiptsOff: false, fbNoAds: false, fbNoSuggest: false, fbNoRefresh: false,
    igRightClick: false, zoomImg: false, thDownload: false, zaloSeen: false, zaloTyping: false,
  };
  // Zalo Web: quyền truy cập *.zalo.me KHÔNG xin lúc cài – chỉ hỏi khi bạn bật công tắc Zalo (quyền tuỳ chọn trong manifest)
  var ZALO = ["zaloSeen", "zaloTyping"];
  var zaloOrigins = chrome.runtime.getManifest().optional_host_permissions || [];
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

  function show(k, value) {
    var el = $(k);
    if (el) el.checked = DEFAULTS[k] ? value !== false : value === true;
  }
  function save(k, on) {
    var patch = {};
    patch[k] = on;
    chrome.storage.sync.set(patch);
  }
  KEYS.forEach(function (k) {
    $(k).addEventListener("change", function () {
      var on = $(k).checked;
      if (!on || ZALO.indexOf(k) < 0 || !chrome.permissions || !zaloOrigins.length) return save(k, on);
      chrome.permissions.request({ origins: zaloOrigins }, function (granted) {
        if (chrome.runtime.lastError || !granted) {
          $(k).checked = false;
          $("permMsg").textContent = "Cần cho phép truy cập chat.zalo.me thì mới chặn được trên Zalo Web.";
          return;
        }
        $("permMsg").textContent = "Đã bật. Tải lại (F5) tab Zalo Web đang mở.";
        save(k, true);
      });
    });
  });
  chrome.storage.sync.get(DEFAULTS, function (v) { KEYS.forEach(function (k) { show(k, v[k]); }); });
  // Đổi ở nơi khác (popup khác, máy khác cùng tài khoản đồng bộ) -> công tắc cập nhật ngay
  chrome.storage.onChanged.addListener(function (c, area) {
    if (area !== "sync") return;
    KEYS.forEach(function (k) { if (c[k]) show(k, c[k].newValue); });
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
})();
