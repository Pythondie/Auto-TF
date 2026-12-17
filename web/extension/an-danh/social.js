/*
 * Diejj134 (Ẩn danh – Website của Trọng Đại) · social.js (world ISOLATED, document_idle; Instagram / Facebook / Threads).
 * Tiện ích nhỏ, TẮT mặc định, bật trong popup:
 *  - igRightClick: chuột phải được vào ảnh / video Instagram, Threads (lớp phủ trong suốt che ảnh bị cho "xuyên qua" 3 giây);
 *  - zoomImg: đưa chuột vào ảnh rồi bấm Ctrl 2 lần -> xem ảnh to nhất có sẵn (Esc / bấm để đóng);
 *  - thDownload: nút ⬇ hiện khi đưa chuột vào video Threads -> lưu bằng trình tải xuống của trình duyệt.
 * Không đếm, không lưu, không gửi gì ra ngoài.
 */
/* global chrome */
(function () {
  "use strict";

  // ------------------------------------------------------------------ hàm thuần (có kiểm thử)

  /** Ảnh lớn nhất: ứng viên rộng nhất trong srcset ("url 640w, url2 1080w" hoặc "url 2x"), không có -> src. */
  function bestSrc(srcset, src) {
    var best = String(src || "");
    var bestW = 0;
    String(srcset || "").split(/,\s+(?=\S)/).forEach(function (part) {
      var m = /^\s*(\S+)\s+(\d+(?:\.\d+)?)([wx])\s*$/.exec(part);
      if (!m) return;
      var w = Number(m[2]) * (m[3] === "x" ? 1000 : 1);
      if (w > bestW && /^https:\/\//i.test(m[1])) {
        bestW = w;
        best = m[1];
      }
    });
    return best;
  }

  /** Địa chỉ video Threads tải thẳng được (máy chủ ảnh / video của Meta, https, không phải blob:). */
  var META_MEDIA = /^https:\/\/(?:[a-z0-9-]+\.)*(?:cdninstagram\.com|fbcdn\.net)\//i;
  function threadsVideoUrl(video) {
    if (!video) return "";
    var list = [video.currentSrc, video.src];
    Array.prototype.forEach.call(video.querySelectorAll ? video.querySelectorAll("source[src]") : [], function (s) { list.push(s.src); });
    for (var i = 0; i < list.length; i++) if (META_MEDIA.test(String(list[i] || ""))) return String(list[i]);
    return "";
  }

  function siteOf(host) {
    host = String(host || "").toLowerCase();
    if (/(?:^|\.)instagram\.com$/.test(host)) return "instagram";
    if (/(?:^|\.)threads\.(?:com|net)$/.test(host)) return "threads";
    if (/(?:^|\.)facebook\.com$/.test(host)) return "facebook";
    return null;
  }

  var api = { bestSrc: bestSrc, threadsVideoUrl: threadsVideoUrl, siteOf: siteOf, META_MEDIA: META_MEDIA };
  if (typeof module === "object" && module && module.exports) {
    module.exports = api; // kiểm thử (Node)
    return;
  }
  if (typeof window === "undefined" || window.__tdSocial) return;
  window.__tdSocial = true;

  var site = siteOf(location.hostname);
  if (!site) return;
  var cfg = { igRightClick: false, zoomImg: false, thDownload: false };
  chrome.storage.sync.get(cfg, function (v) { if (!chrome.runtime.lastError) Object.assign(cfg, v); });
  chrome.storage.onChanged.addListener(function (c, area) {
    if (area !== "sync") return;
    Object.keys(cfg).forEach(function (k) { if (c[k]) cfg[k] = c[k].newValue === true; });
    if (!cfg.thDownload) hideDl();
  });

  var px = -1;
  var py = -1;
  window.addEventListener("mousemove", function (e) {
    px = e.clientX;
    py = e.clientY;
    if (cfg.thDownload && site === "threads") scheduleDl();
  }, { passive: true, capture: true });

  function mediaAt(x, y, tags) {
    if (x < 0 || !document.elementsFromPoint) return null;
    var stack = document.elementsFromPoint(x, y);
    for (var i = 0; i < stack.length; i++) if (tags.indexOf(stack[i].tagName) >= 0) return { el: stack[i], above: stack.slice(0, i) };
    return null;
  }

  var tip = null;
  function say(text) {
    if (!tip) {
      tip = document.createElement("div");
      tip.setAttribute("role", "status");
      tip.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;background:#111;color:#fff;" +
        "font:500 13px/1.4 system-ui,sans-serif;padding:9px 14px;border:1px solid rgba(255,255,255,.18);border-radius:999px;pointer-events:none";
    }
    tip.textContent = text;
    (document.body || document.documentElement).appendChild(tip);
    clearTimeout(say.t);
    say.t = setTimeout(function () { if (tip) tip.remove(); }, 3000);
  }

  // ------------------------------------------------------------------ chuột phải vào ảnh (Instagram / Threads)
  var lifted = [];
  function restore() {
    lifted.forEach(function (x) { x[0].style.setProperty("pointer-events", x[1], x[2]); });
    lifted = [];
  }
  if (site === "instagram" || site === "threads") {
    window.addEventListener("mousedown", function (e) {
      if (e.button !== 2 || !cfg.igRightClick) return;
      restore();
      var hit = mediaAt(e.clientX, e.clientY, ["IMG", "VIDEO"]);
      if (!hit || !hit.above.length) return;
      hit.above.forEach(function (el) {
        if (el.contains(hit.el) || el === document.documentElement || el === document.body) return;
        lifted.push([el, el.style.getPropertyValue("pointer-events"), el.style.getPropertyPriority("pointer-events")]);
        el.style.setProperty("pointer-events", "none", "important");
      });
      setTimeout(restore, 3000);
    }, true);
    window.addEventListener("contextmenu", function (e) {
      if (!cfg.igRightClick) return;
      var t = e.target;
      // trang chặn menu chuột phải trên ảnh -> không cho trang nhận sự kiện, menu của trình duyệt hiện bình thường
      if (t && (t.tagName === "IMG" || t.tagName === "VIDEO")) e.stopImmediatePropagation();
      if (lifted.length) setTimeout(restore, 0);
    }, true);
  }

  // ------------------------------------------------------------------ phóng to ảnh: Ctrl 2 lần
  var lastCtrl = 0;
  var viewer = null;
  function closeViewer() {
    if (viewer) viewer.remove();
    viewer = null;
  }
  function openViewer(src) {
    closeViewer();
    viewer = document.createElement("div");
    viewer.setAttribute("role", "dialog");
    viewer.setAttribute("aria-label", "Ảnh phóng to – bấm hoặc Esc để đóng");
    viewer.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.88);display:flex;align-items:center;" +
      "justify-content:center;cursor:zoom-out";
    var img = document.createElement("img");
    img.src = src;
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    img.style.cssText = "max-width:96vw;max-height:96vh;object-fit:contain;box-shadow:0 8px 40px rgba(0,0,0,.6)";
    var open = document.createElement("a");
    open.href = src;
    open.target = "_blank";
    open.rel = "noopener noreferrer";
    open.textContent = "Mở ảnh gốc ↗";
    open.style.cssText = "position:fixed;top:14px;right:16px;color:#fff;background:#111;border:1px solid rgba(255,255,255,.25);" +
      "padding:6px 12px;border-radius:999px;font:500 13px system-ui,sans-serif;text-decoration:none";
    open.addEventListener("click", function (e) { e.stopPropagation(); });
    viewer.appendChild(img);
    viewer.appendChild(open);
    viewer.addEventListener("click", closeViewer);
    (document.body || document.documentElement).appendChild(viewer);
  }
  window.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && viewer) {
      closeViewer();
      return;
    }
    if (e.key !== "Control" || e.repeat || !cfg.zoomImg) {
      lastCtrl = 0;
      return;
    }
    var now = Date.now();
    if (now - lastCtrl > 450) {
      lastCtrl = now;
      return;
    }
    lastCtrl = 0;
    var hit = mediaAt(px, py, ["IMG"]);
    if (!hit) return;
    var src = bestSrc(hit.el.getAttribute("srcset"), hit.el.currentSrc || hit.el.src);
    if (/^https:\/\//i.test(src)) openViewer(src);
  }, true);

  // ------------------------------------------------------------------ Threads: nút ⬇ trên video
  var dlBtn = null;
  var dlVideo = null;
  var dlRaf = 0;
  function hideDl() {
    if (dlBtn) dlBtn.style.display = "none";
    dlVideo = null;
  }
  function scheduleDl() {
    if (dlRaf) return;
    dlRaf = requestAnimationFrame(function () {
      dlRaf = 0;
      if (dlBtn && document.elementFromPoint(px, py) === dlBtn) return;
      var hit = mediaAt(px, py, ["VIDEO"]);
      if (!hit) return hideDl();
      dlVideo = hit.el;
      if (!dlBtn) {
        dlBtn = document.createElement("button");
        dlBtn.type = "button";
        dlBtn.textContent = "⬇";
        dlBtn.title = "Diejj134: tải video này";
        dlBtn.setAttribute("aria-label", "Tải video này");
        dlBtn.style.cssText = "position:fixed;z-index:2147483647;width:36px;height:36px;border-radius:999px;border:1px solid rgba(255,255,255,.3);" +
          "background:rgba(17,17,17,.85);color:#fff;font:600 16px system-ui,sans-serif;cursor:pointer";
        dlBtn.addEventListener("click", function (e) {
          e.preventDefault();
          e.stopPropagation();
          var url = threadsVideoUrl(dlVideo);
          if (!url) return say("Không tải được video này (trang phát dạng luồng).");
          chrome.runtime.sendMessage({ type: "th-download", url: url }, function (res) {
            say(chrome.runtime.lastError || !res || !res.ok ? "Không tải được video này." : "Đang tải video…");
          });
        }, true);
        (document.body || document.documentElement).appendChild(dlBtn);
      }
      var r = dlVideo.getBoundingClientRect();
      if (r.width < 80 || r.height < 80) return hideDl();
      dlBtn.style.top = Math.max(4, r.top + 8) + "px";
      dlBtn.style.left = Math.max(4, r.right - 44) + "px";
      dlBtn.style.display = "block";
    });
  }
  window.addEventListener("scroll", function () { if (dlBtn && dlBtn.style.display !== "none") hideDl(); }, { passive: true, capture: true });
})();
