/*
 * Ẩn danh – Website của Trọng Đại · tiktok.js (world ISOLATED, chỉ trên www.tiktok.com).
 *  - Nút "⬇ Tải video": lưu video đang xem về máy (bản gốc của trình phát web, không chèn logo).
 *    Tải bằng chính trình duyệt của bạn (đi thẳng từ máy chủ video của TikTok về máy), không qua máy chủ nào khác.
 *  - Nút "🕵️ Xem ẩn danh" trên trang cá nhân: mở hồ sơ đó ở trang Tra cứu TikTok của website (không dùng tài khoản của bạn).
 * Không đọc tin nhắn / mật khẩu, không gửi dữ liệu đi đâu.
 */
/* global chrome */
(function () {
  "use strict";

  // ------------------------------------------------------------------ hàm thuần (có kiểm thử)

  var HANDLE = /^[A-Za-z0-9._]{1,30}$/;

  /** Tác giả + mã video từ đường dẫn trang (/@ten/video/123) hoặc các liên kết quanh video. */
  function identify(pathname, links) {
    var all = [String(pathname || "")].concat(links || []);
    for (var i = 0; i < all.length; i++) {
      var m = /\/@([A-Za-z0-9._]{1,30})\/(?:video|photo)\/(\d{6,25})/.exec(all[i]);
      if (m) return { author: m[1], id: m[2] };
    }
    return { author: "", id: "" };
  }

  /** Tên tài khoản nếu đang ở trang cá nhân (/@ten, không phải trang video). */
  function profileHandle(pathname) {
    var m = /^\/@([^/?#]+)\/?$/.exec(String(pathname || ""));
    if (!m) return "";
    var h = decodeURIComponent(m[1]);
    return HANDLE.test(h) ? h : "";
  }

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  /** Tên file an toàn: tiktok_@tacgia_ma.mp4 (thiếu thông tin -> tiktok_ngay-gio.mp4). */
  function fileName(author, id, now) {
    var a = HANDLE.test(String(author || "")) ? String(author) : "";
    var v = /^\d{6,25}$/.test(String(id || "")) ? String(id) : "";
    if (a && v) return "tiktok_@" + a + "_" + v + ".mp4";
    if (v) return "tiktok_" + v + ".mp4";
    var d = now instanceof Date ? now : new Date();
    return "tiktok_" + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "-" + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()) + ".mp4";
  }

  /** Chọn video cần tải: ưu tiên video đang phát, rồi video hiện trên màn hình nhiều nhất. Trả chỉ số hoặc -1. */
  function pickVideo(list) {
    var best = -1;
    var bestScore = 0;
    for (var i = 0; i < list.length; i++) {
      var v = list[i];
      if (!v || !/^https?:/i.test(String(v.src || "")) || !(v.area > 0)) continue;
      var score = v.area + (v.paused ? 0 : 1e9);
      if (score > bestScore) { best = i; bestScore = score; }
    }
    return best;
  }

  var api = { identify: identify, profileHandle: profileHandle, fileName: fileName, pickVideo: pickVideo };
  if (typeof module === "object" && module && module.exports) {
    module.exports = api; // kiểm thử (Node)
    return;
  }
  if (typeof chrome === "undefined" || !chrome.runtime || window.__tdAnDanhTT) return;
  window.__tdAnDanhTT = true;

  // ------------------------------------------------------------------ giao diện trên trang TikTok

  var cfg = { ttDownload: true };
  var homepage = "";
  try {
    homepage = chrome.runtime.getManifest().homepage_url || "";
  } catch (e) { /* bỏ qua */ }
  var site = homepage ? new URL(homepage).origin : "";

  var root = null;
  var dlBtn = null;
  var anonBtn = null;
  var toastEl = null;
  var toastTimer = 0;
  var busy = false;

  function build() {
    if (root || !document.body) return;
    var host = document.createElement("div");
    host.id = "td-an-danh";
    host.style.cssText = "position:fixed;left:16px;bottom:16px;z-index:2147483646;";
    root = host.attachShadow({ mode: "closed" });
    root.innerHTML =
      "<style>" +
      ".w{display:flex;flex-direction:column;align-items:flex-start;gap:8px;font:600 13px/1.2 system-ui,-apple-system,'Segoe UI',sans-serif}" +
      "button{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:8px 14px;border-radius:999px;" +
      "background:#000;color:#fff;border:1px solid rgba(255,255,255,.28);box-shadow:0 6px 20px rgba(0,0,0,.4)}" +
      "button:hover{background:#1c1917}button:focus-visible{outline:2px solid #93c5fd;outline-offset:2px}" +
      "button[hidden]{display:none}button[aria-busy=true]{opacity:.7;cursor:progress}" +
      ".t{max-width:min(320px,80vw);padding:8px 12px;border-radius:12px;background:#111;color:#fff;font-weight:500;border:1px solid rgba(255,255,255,.18)}" +
      ".t[hidden]{display:none}" +
      "</style>" +
      "<div class='w'><div class='t' role='status' hidden></div>" +
      "<button type='button' class='a' hidden title='Mở hồ sơ này trên trang Tra cứu (không dùng tài khoản của bạn)'>🕵️ Xem ẩn danh</button>" +
      "<button type='button' class='d' hidden title='Lưu video đang xem về máy (không chèn logo)'>⬇ Tải video</button></div>";
    dlBtn = root.querySelector(".d");
    anonBtn = root.querySelector(".a");
    toastEl = root.querySelector(".t");
    dlBtn.addEventListener("click", download);
    anonBtn.addEventListener("click", openAnon);
    document.documentElement.appendChild(host);
  }

  function toast(text, ms) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, ms || 3500);
  }

  function videos() {
    var vh = window.innerHeight;
    var vw = window.innerWidth;
    var els = Array.prototype.slice.call(document.querySelectorAll("video"));
    return els.map(function (el) {
      var r = el.getBoundingClientRect();
      var w = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0));
      var h = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
      return { el: el, src: el.currentSrc || el.src || "", paused: el.paused, area: w * h };
    });
  }

  function linksNear(el) {
    var out = [];
    var node = el;
    for (var i = 0; node && i < 14 && out.length === 0; i++) {
      if (node.querySelectorAll) {
        var as = node.querySelectorAll("a[href*='/video/'],a[href*='/photo/']");
        for (var j = 0; j < as.length && j < 5; j++) out.push(as[j].getAttribute("href") || "");
      }
      node = node.parentElement;
    }
    return out;
  }

  function refresh() {
    build();
    if (!root) return;
    var list = videos();
    var hasVideo = list.some(function (v) { return v.area > 0; });
    dlBtn.hidden = !(cfg.ttDownload && hasVideo);
    anonBtn.hidden = !(site && profileHandle(location.pathname));
  }

  function saveBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.style.display = "none";
    document.documentElement.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }

  // Cách 1: tải trong trang (gửi kèm cookie + Referer của TikTok như trình phát). Cách 2: nhờ trình quản lý tải xuống.
  function viaPage(src, name) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 90000);
    return fetch(src, { credentials: "include", signal: ctrl.signal })
      .then(function (res) {
        var type = res.headers.get("content-type") || "";
        if (!res.ok || /text\/html|json/i.test(type)) throw new Error("http");
        return res.blob();
      })
      .then(function (blob) {
        if (blob.size < 30000) throw new Error("small");
        saveBlob(blob, name);
        return true;
      })
      .finally(function () { clearTimeout(timer); });
  }

  function viaDownloads(src, name) {
    return new Promise(function (resolve) {
      try {
        chrome.runtime.sendMessage({ type: "tt-download", url: src, filename: name }, function (res) {
          resolve(!chrome.runtime.lastError && res && res.ok === true);
        });
      } catch (e) {
        resolve(false);
      }
    });
  }

  function download() {
    if (busy) return;
    var list = videos();
    var i = pickVideo(list);
    if (i < 0) {
      toast("Chưa thấy video tải được. Bấm mở video (cho phát) rồi bấm Tải lại.");
      return;
    }
    var v = list[i];
    var who = identify(location.pathname, linksNear(v.el));
    var name = fileName(who.author, who.id, new Date());
    busy = true;
    dlBtn.setAttribute("aria-busy", "true");
    toast("Đang tải video…", 60000);
    viaPage(v.src, name)
      .catch(function () {
        return viaDownloads(v.src, name).then(function (ok) {
          if (!ok) throw new Error("dl");
          return "downloads";
        });
      })
      .then(function (how) {
        toast(how === "downloads" ? "Đang lưu vào thư mục Tải xuống / TikTok…" : "✅ Đã lưu " + name);
      })
      .catch(function () {
        toast("Không tải được video này (có thể là bài ảnh, video riêng tư hoặc TikTok vừa đổi cách phát). Thử mở video ở trang riêng rồi bấm lại.", 7000);
      })
      .finally(function () {
        busy = false;
        dlBtn.removeAttribute("aria-busy");
      });
  }

  function openAnon() {
    var h = profileHandle(location.pathname);
    if (!h || !site) return;
    window.open(site + "/mang-xa-hoi?tiktok=" + encodeURIComponent(h), "_blank", "noopener");
  }

  chrome.runtime.onMessage.addListener(function (msg) {
    if (msg && msg.type === "tt-download-failed") toast("Tải video bị gián đoạn. Tải lại trang (F5) rồi thử lại.", 6000);
  });

  chrome.storage.sync.get({ ttDownload: true }, function (v) {
    cfg.ttDownload = v.ttDownload !== false;
    refresh();
  });
  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area === "sync" && changes.ttDownload) {
      cfg.ttDownload = changes.ttDownload.newValue !== false;
      refresh();
    }
  });

  setInterval(refresh, 1200);
  document.addEventListener("visibilitychange", refresh);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", refresh);
  else refresh();
})();
