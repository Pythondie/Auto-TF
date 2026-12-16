/*
 * Ẩn danh – Website của Trọng Đại · tiktok.js (world ISOLATED, chỉ trên www.tiktok.com; dùng hàm của tt-core.js).
 *  Điều khiển từ biểu tượng tiện ích trên thanh công cụ (popup) hoặc phím tắt Alt+Shift+T – không chèn nút nổi lên trang
 *  (bật lại nút nổi trong popup nếu muốn).
 *  - "⬇ Tải video": lưu video đang xem (bản gốc của trình phát web, không chèn logo) – tải thẳng từ máy chủ TikTok về máy.
 *  - "🕵️ Xem ẩn danh" trên trang cá nhân: mở hồ sơ đó ở trang Tra cứu TikTok của website (không dùng tài khoản của bạn).
 *  - "⚙ Công cụ": tốc độ 0,25–4×, phát nền, hình trong hình, chụp khung hình, chế độ sạch, bộ cân bằng 10 dải + tăng âm
 *    lượng 200% + chống vỡ tiếng + 8D, lọc từ khoá (video + bình luận), thông tin video, tải nhạc / ảnh / phụ đề .srt,
 *    số liệu kênh + xuất CSV / JSON, thời gian xem + lịch sử xem (lưu trên máy), tự dừng khi tab khác phát tiếng.
 * Dữ liệu video lấy từ chính phản hồi trang TikTok đã tải (hook.js chuyển sang) – không gọi máy chủ nào khác.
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

  /** Video "hiện tại" (để xem thông tin, chỉnh tốc độ, chụp hình…): đang phát + hiện nhiều nhất, kể cả nguồn blob:. -1 nếu không có. */
  function currentIndex(list) {
    var best = -1;
    var bestScore = 0;
    for (var i = 0; i < list.length; i++) {
      var v = list[i];
      if (!v || !(v.area > 0)) continue;
      var score = v.area + (v.paused ? 0 : 1e9);
      if (score > bestScore) { best = i; bestScore = score; }
    }
    return best;
  }

  /** Mã video từ đường dẫn trang /@ten/video/123 hoặc /video/123. */
  function pageVideoId(pathname) {
    var m = /\/(?:video|photo)\/(\d{6,25})(?:[/?#]|$)/.exec(String(pathname || ""));
    return m ? m[1] : "";
  }

  var api = { identify: identify, profileHandle: profileHandle, fileName: fileName, pickVideo: pickVideo, currentIndex: currentIndex, pageVideoId: pageVideoId };
  if (typeof module === "object" && module && module.exports) {
    module.exports = api; // kiểm thử (Node)
    return;
  }
  if (typeof chrome === "undefined" || !chrome.runtime || window.__tdAnDanhTT) return;
  window.__tdAnDanhTT = true;

  var T = window.TDTT;
  if (!T) return;

  // ------------------------------------------------------------------ cài đặt + dữ liệu video

  // ttButtons: nút nổi trên trang (mặc định TẮT – dùng biểu tượng tiện ích trên thanh công cụ / phím tắt Alt+Shift+T)
  var cfg = { ttDownload: true, ttButtons: false, ttAudio: false, ttBgPlay: false, tt: T.normSettings({}) };
  var homepage = "";
  try {
    homepage = chrome.runtime.getManifest().homepage_url || "";
  } catch (e) { /* bỏ qua */ }
  var site = homepage ? new URL(homepage).origin : "";

  var items = new Map(); // id -> video rút gọn (từ phản hồi của chính trang TikTok)
  function addItems(list) {
    list.forEach(function (x) {
      items.delete(x.id);
      items.set(x.id, x);
    });
    while (items.size > 800) items.delete(items.keys().next().value);
  }
  document.addEventListener("tdandanh:items", function (e) {
    if (typeof e.detail !== "string") return;
    try {
      addItems(T.extractItems(JSON.parse(e.detail)));
    } catch (err) { /* không phải JSON */ }
  });
  function readRehydration() {
    ["__UNIVERSAL_DATA_FOR_REHYDRATION__", "SIGI_STATE"].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el || !el.textContent) return;
      try {
        addItems(T.extractItems(JSON.parse(el.textContent)));
      } catch (err) { /* bỏ qua */ }
    });
  }

  var saveTimer = 0;
  function saveTT() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { chrome.storage.sync.set({ tt: cfg.tt }); }, 350);
  }
  function setTT(key, value) {
    cfg.tt[key] = value;
    cfg.tt = T.normSettings(cfg.tt);
    saveTT();
    applyAll();
  }

  // ------------------------------------------------------------------ tiện ích DOM

  /** Tạo phần tử: h("button", {class: "x", onclick: f}, ["chữ", nodeKhác]). Chữ luôn qua textContent (an toàn). */
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === undefined || v === null || v === false) return;
      if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else if (k === "text") el.textContent = v;
      else if (k in el && k !== "list" && k !== "class") el[k] = v;
      else el.setAttribute(k === "class" ? "class" : k, v === true ? "" : String(v));
    });
    (kids || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return el;
  }

  function videos() {
    var vh = window.innerHeight;
    var vw = window.innerWidth;
    var els = Array.prototype.slice.call(document.querySelectorAll("video"));
    return els.map(function (el) {
      var r = el.getBoundingClientRect();
      var w = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0));
      var hh = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
      return { el: el, src: el.currentSrc || el.src || "", paused: el.paused, area: w * hh };
    });
  }

  function current() {
    var list = videos();
    var i = currentIndex(list);
    return i < 0 ? null : list[i];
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

  /** Dữ liệu của video đang xem: theo mã trên trang / liên kết quanh video, rồi theo địa chỉ file video. */
  function itemFor(v) {
    if (!v) return null;
    var who = identify(location.pathname, linksNear(v.el));
    var id = who.id || pageVideoId(location.pathname);
    if (id && items.has(id)) return items.get(id);
    var found = null;
    if (/^https:/i.test(v.src)) {
      items.forEach(function (x) {
        if (!found && x.video.some(function (u) { return T.sameMedia(u, v.src); })) found = x;
      });
    }
    return found;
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

  function saveText(text, name, type) {
    saveBlob(new Blob([text], { type: type || "text/plain;charset=utf-8" }), name);
  }

  // ------------------------------------------------------------------ tải file

  // Cách 1: tải trong trang (kèm cookie + Referer của TikTok như trình phát). Cách 2: nhờ trình quản lý tải xuống.
  function viaPage(src, name, minSize) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 90000);
    return fetch(src, { credentials: "include", signal: ctrl.signal })
      .then(function (res) {
        var type = res.headers.get("content-type") || "";
        if (!res.ok || /text\/html|json/i.test(type)) throw new Error("http");
        return res.blob();
      })
      .then(function (blob) {
        if (blob.size < (minSize || 30000)) throw new Error("small");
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

  /** Thử lần lượt các địa chỉ trong trang, cuối cùng nhờ trình tải xuống. -> "page" | "downloads". */
  function saveFrom(urls, name, minSize) {
    var list = urls.filter(function (u) { return /^https:/i.test(u); });
    if (!list.length) return Promise.reject(new Error("none"));
    var p = Promise.reject(new Error("start"));
    list.slice(0, 3).forEach(function (u) {
      p = p.catch(function () { return viaPage(u, name, minSize).then(function () { return "page"; }); });
    });
    return p.catch(function () {
      return viaDownloads(list[0], name).then(function (ok) {
        if (!ok) throw new Error("dl");
        return "downloads";
      });
    });
  }

  function fetchText(url) {
    return fetch(url, { credentials: "include" })
      .then(function (r) {
        if (!r.ok) throw new Error("http");
        return r.text();
      })
      .catch(function () {
        return new Promise(function (resolve, reject) {
          try {
            chrome.runtime.sendMessage({ type: "tt-fetch-text", url: url }, function (res) {
              if (!chrome.runtime.lastError && res && res.ok) resolve(res.text);
              else reject(new Error("bg"));
            });
          } catch (e) { reject(e); }
        });
      });
  }

  // ------------------------------------------------------------------ giao diện (shadow DOM đóng – trang không đọc / sửa được)

  var root = null;
  var dlBtn = null;
  var anonBtn = null;
  var toolBtn = null;
  var panel = null;
  var body = null;
  var toastEl = null;
  var toastTimer = 0;
  var busy = false;
  var tab = "play";

  var CSS =
    ".w{display:flex;flex-direction:column;align-items:flex-start;gap:8px;font:600 13px/1.35 system-ui,-apple-system,'Segoe UI',sans-serif;color:#fff}" +
    ".row{display:flex;gap:8px;flex-wrap:wrap}" +
    "button{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:8px 14px;border-radius:999px;" +
    "background:#000;color:#fff;border:1px solid rgba(255,255,255,.28);box-shadow:0 6px 20px rgba(0,0,0,.4)}" +
    "button:hover{background:#1c1917}button:focus-visible,select:focus-visible,input:focus-visible,textarea:focus-visible{outline:2px solid #93c5fd;outline-offset:2px}" +
    "button[hidden],[hidden]{display:none!important}button[aria-busy=true]{opacity:.7;cursor:progress}button:disabled{opacity:.4;cursor:not-allowed}" +
    ".t{max-width:min(340px,86vw);padding:8px 12px;border-radius:12px;background:#111;color:#fff;font-weight:500;border:1px solid rgba(255,255,255,.18)}" +
    ".p{box-sizing:border-box;width:min(370px,92vw);max-height:min(72vh,620px);display:flex;flex-direction:column;background:#0a0a0a;" +
    "border:1px solid rgba(255,255,255,.2);border-radius:16px;box-shadow:0 12px 40px rgba(0,0,0,.6);overflow:hidden}" +
    ".hd{display:flex;align-items:center;justify-content:space-between;padding:10px 12px 6px}.hd b{font-size:14px}" +
    ".hd button{min-height:28px;padding:4px 10px;box-shadow:none}" +
    ".tabs{display:flex;gap:4px;padding:0 10px 8px;overflow-x:auto;border-bottom:1px solid rgba(255,255,255,.12)}" +
    ".tabs button{min-height:30px;padding:5px 10px;font-size:12px;box-shadow:none;white-space:nowrap}" +
    ".tabs button[aria-selected=true]{background:#fff;color:#000}" +
    ".b{padding:10px 12px 14px;overflow-y:auto;font-weight:500;display:flex;flex-direction:column;gap:10px}" +
    ".b button{min-height:32px;padding:6px 12px;font-size:12px;box-shadow:none}" +
    "label.c{display:flex;align-items:center;justify-content:space-between;gap:10px;cursor:pointer}" +
    "input[type=checkbox]{width:18px;height:18px;accent-color:#fff;flex:none}" +
    "select,input[type=number],textarea{box-sizing:border-box;background:#111;color:#fff;border:1px solid rgba(255,255,255,.25);border-radius:8px;padding:6px 8px;font:inherit}" +
    "textarea{width:100%;min-height:64px;resize:vertical}input[type=range]{accent-color:#fff;width:100%}" +
    ".eq{display:grid;grid-template-columns:repeat(10,1fr);gap:2px;text-align:center;font-size:10px;color:#a8a29e}" +
    ".eq input{writing-mode:vertical-lr;direction:rtl;width:22px;height:96px;margin:0 auto}" +
    ".m{color:#a8a29e;font-size:12px}.g{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;font-size:12px}.g dt{color:#a8a29e}.g dd{margin:0;word-break:break-word}" +
    "ol{margin:0;padding-left:18px;font-size:12px;display:flex;flex-direction:column;gap:4px}a{color:#93c5fd}h3{margin:4px 0 0;font-size:13px}";

  function build() {
    if (root || !document.body) return;
    var host = document.createElement("div");
    host.id = "td-an-danh";
    host.style.cssText = "position:fixed;left:16px;bottom:16px;z-index:2147483646;";
    root = host.attachShadow({ mode: "closed" });
    root.appendChild(h("style", { text: CSS }));
    toastEl = h("div", { class: "t", role: "status", hidden: true });
    body = h("div", { class: "b" });
    var tabs = h("div", { class: "tabs", role: "tablist" });
    [["play", "Phát"], ["audio", "Âm thanh"], ["video", "Video"], ["channel", "Kênh"], ["filter", "Lọc"], ["time", "Thời gian"]].forEach(function (t) {
      tabs.appendChild(h("button", { type: "button", role: "tab", "data-tab": t[0], text: t[1], onclick: function () { tab = t[0]; render(true); } }));
    });
    panel = h("div", { class: "p", role: "dialog", "aria-label": "Công cụ TikTok", hidden: true }, [
      h("div", { class: "hd" }, [h("b", { text: "⚙ Công cụ TikTok" }), h("button", { type: "button", text: "Đóng", onclick: function () { togglePanel(false); } })]),
      tabs,
      body,
    ]);
    panel.addEventListener("keydown", function (e) { if (e.key === "Escape") togglePanel(false); });
    anonBtn = h("button", { type: "button", hidden: true, title: "Mở hồ sơ này trên trang Tra cứu (không dùng tài khoản của bạn)", text: "🕵️ Xem ẩn danh", onclick: openAnon });
    dlBtn = h("button", { type: "button", hidden: true, title: "Lưu video đang xem về máy (không chèn logo)", text: "⬇ Tải video", onclick: download });
    toolBtn = h("button", { type: "button", hidden: true, title: "Tốc độ, âm thanh, phát nền, thông tin video, số liệu kênh…", "aria-expanded": "false", text: "⚙", onclick: function () { togglePanel(); } });
    root.appendChild(h("div", { class: "w" }, [panel, toastEl, anonBtn, h("div", { class: "row" }, [toolBtn, dlBtn])]));
    document.documentElement.appendChild(host);
  }

  function toast(text, ms) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, ms || 3500);
  }

  function togglePanel(open) {
    if (!panel) return;
    var show = open === undefined ? panel.hidden : open;
    panel.hidden = !show;
    toolBtn.setAttribute("aria-expanded", String(show));
    if (show) {
      render(true);
      var first = panel.querySelector("[aria-selected=true]");
      if (first) first.focus();
    }
  }

  function check(label, on, onchange, hint) {
    return h("label", { class: "c", title: hint || null }, [h("span", { text: label }), h("input", { type: "checkbox", checked: !!on, onchange: function (e) { onchange(e.target.checked); } })]);
  }

  function btn(label, onclick, disabled, title) {
    return h("button", { type: "button", text: label, onclick: onclick, disabled: !!disabled, title: title || null });
  }

  function dl(rows) {
    var g = h("dl", { class: "g" });
    rows.forEach(function (r) {
      if (r[1] === "" || r[1] === null || r[1] === undefined) return;
      g.appendChild(h("dt", { text: r[0] }));
      g.appendChild(h("dd", { text: String(r[1]) }));
    });
    return g;
  }

  function render(force) {
    if (!panel || panel.hidden) return;
    Array.prototype.forEach.call(panel.querySelectorAll("[data-tab]"), function (b) {
      b.setAttribute("aria-selected", String(b.getAttribute("data-tab") === tab));
    });
    var typing = root.activeElement && root.activeElement.closest && root.activeElement.closest(".b");
    if (typing && !force) return; // đang gõ / kéo trong bảng -> không vẽ lại kẻo mất chữ
    body.textContent = "";
    var fn = { play: renderPlay, audio: renderAudio, video: renderVideo, channel: renderChannel, filter: renderFilter, time: renderTime }[tab];
    (fn || renderPlay)().forEach(function (n) { if (n) body.appendChild(n); });
  }

  // ---- tab Phát
  function renderPlay() {
    var sel = h("select", { "aria-label": "Tốc độ phát", onchange: function (e) { setTT("speed", Number(e.target.value)); } });
    T.SPEEDS.forEach(function (s) { sel.appendChild(h("option", { value: String(s), selected: s === cfg.tt.speed, text: String(s).replace(".", ",") + "×" })); });
    return [
      h("label", { class: "c" }, [h("span", { text: "Tốc độ phát" }), sel]),
      check("Phát nền (chuyển tab / thu nhỏ vẫn phát)", cfg.ttBgPlay, function (v) { chrome.storage.sync.set({ ttBgPlay: v }); }),
      check("Tự bật hình trong hình khi rời tab", cfg.tt.pip, function (v) { setTT("pip", v); }, "Trình duyệt hỗ trợ: Chrome / Edge mới"),
      check("Chế độ sạch (ẩn chữ, nút trên video)", cfg.tt.clean, function (v) { setTT("clean", v); }),
      check("Tự dừng khi tab khác phát tiếng", cfg.tt.autoPause, function (v) { setTT("autoPause", v); }),
      h("div", { class: "row" }, [
        btn("🖼 Hình trong hình", pipNow),
        btn("📸 Chụp khung hình", capture),
        btn("⏮ Trước", function () { go(-1); }),
        btn("⏭ Tiếp", function () { go(1); }),
      ]),
      h("p", { class: "m", text: "Phím tắt trình duyệt: nút ⏭ / ⏮ trên bàn phím hoặc tai nghe cũng chuyển video." }),
    ];
  }

  // ---- tab Âm thanh
  function renderAudio() {
    var out = [check("Bật âm thanh nâng cao", cfg.ttAudio, function (v) {
      chrome.storage.sync.set({ ttAudio: v });
      toast(v ? "Đã bật. Tải lại trang (F5) để áp dụng cho video." : "Đã tắt. Tải lại trang (F5) để trả âm thanh gốc.", 5000);
    })];
    out.push(h("p", { class: "m", text: "Bộ cân bằng, tăng âm lượng, chống vỡ tiếng và 8D chạy ngay trên máy bạn. Video nào không hỗ trợ sẽ tự phát bình thường." }));
    var preset = h("select", { "aria-label": "Kiểu âm thanh", onchange: function (e) { setTT("eq", e.target.value); render(true); } });
    Object.keys(T.PRESETS).forEach(function (k) { preset.appendChild(h("option", { value: k, selected: cfg.tt.eq === k, text: T.PRESETS[k].name })); });
    preset.appendChild(h("option", { value: "custom", selected: cfg.tt.eq === "custom", text: "Tự chỉnh" }));
    out.push(h("label", { class: "c" }, [h("span", { text: "Bộ cân bằng" }), preset]));
    var gains = T.eqGains(cfg.tt.eq, cfg.tt.eqCustom);
    var eq = h("div", { class: "eq" });
    T.BANDS.forEach(function (f, i) {
      var label = f >= 1000 ? f / 1000 + "k" : String(f);
      eq.appendChild(h("label", {}, [
        h("input", {
          type: "range", min: "-12", max: "12", step: "1", value: String(gains[i]), "aria-label": label + " Hz",
          oninput: function (e) {
            var g = T.eqGains(cfg.tt.eq, cfg.tt.eqCustom);
            g[i] = Number(e.target.value);
            cfg.tt.eq = "custom";
            preset.value = "custom";
            setTT("eqCustom", g);
          },
        }),
        h("div", { text: label }),
      ]));
    });
    out.push(eq);
    var boostLabel = h("span", { text: "Âm lượng: " + cfg.tt.boost + "%" });
    out.push(h("label", {}, [boostLabel, h("input", {
      type: "range", min: "0", max: "200", step: "5", value: String(cfg.tt.boost), "aria-label": "Âm lượng",
      oninput: function (e) { boostLabel.textContent = "Âm lượng: " + e.target.value + "%"; setTT("boost", Number(e.target.value)); },
    })]));
    out.push(check("Chống vỡ tiếng khi to", cfg.tt.limiter, function (v) { setTT("limiter", v); }));
    out.push(check("Âm thanh 8D (xoay quanh đầu – dùng tai nghe)", cfg.tt.d8, function (v) { setTT("d8", v); }));
    if (cfg.ttAudio && actxFailed) out.push(h("p", { class: "m", text: "Video đang xem chưa nhận âm thanh nâng cao – tải lại trang (F5)." }));
    return out;
  }

  // ---- tab Video
  function renderVideo() {
    var v = current();
    if (!v) return [h("p", { class: "m", text: "Chưa thấy video. Mở 1 video rồi bấm lại tab này." })];
    var it = itemFor(v);
    var el = v.el;
    var q = el.getVideoPlaybackQuality ? el.getVideoPlaybackQuality() : null;
    var fps = q && el.currentTime > 2 && q.totalVideoFrames > 0 ? Math.round(q.totalVideoFrames / el.currentTime) : 0;
    var rows = [
      ["Kích thước", el.videoWidth ? el.videoWidth + "×" + el.videoHeight : it && it.width ? it.width + "×" + it.height : ""],
      ["Thời lượng", isFinite(el.duration) && el.duration > 0 ? T.fmtDuration(el.duration) : it && it.duration ? T.fmtDuration(it.duration) : ""],
      ["Khung hình", fps ? "≈ " + fps + " hình/giây" : ""],
    ];
    if (it) {
      rows.push(
        ["Mã hoá", it.codec], ["Bitrate", it.bitrate ? Math.round(it.bitrate / 1000) + " kbps" : ""],
        ["Dung lượng", it.size ? (it.size / 1048576).toFixed(1).replace(".", ",") + " MB" : ""],
        ["Tác giả", it.author ? "@" + it.author + (it.nickname ? " (" + it.nickname + ")" : "") : ""],
        ["Đăng lúc", it.createTime ? new Date(it.createTime * 1000).toLocaleString("vi-VN") : ""],
        ["Lượt xem", T.fmtCount(it.stats.plays)], ["Thích", T.fmtCount(it.stats.likes)],
        ["Bình luận", T.fmtCount(it.stats.comments)], ["Chia sẻ", T.fmtCount(it.stats.shares)], ["Lưu", T.fmtCount(it.stats.saves)],
        ["Tương tác", it.stats.plays ? T.er(it).toFixed(2).replace(".", ",") + "%" : ""],
        ["Nhạc", it.musicTitle ? it.musicTitle + (it.musicAuthor ? " – " + it.musicAuthor : "") : ""],
        ["Hashtag", it.hashtags.length ? "#" + it.hashtags.slice(0, 8).join(" #") : ""]
      );
    }
    var out = [dl(rows)];
    if (!it) out.push(h("p", { class: "m", text: "Chưa có số liệu của video này (TikTok chưa gửi). Cuộn sang video khác rồi quay lại, hoặc mở video ở trang riêng." }));
    out.push(h("div", { class: "row" }, [
      btn("⬇ Video", download),
      btn("🎵 Nhạc MP3", function () { saveMusic(it); }, !(it && it.music)),
      btn("🖼 Ảnh (" + (it ? it.images.length : 0) + ")", function () { saveImages(it); }, !(it && it.images.length)),
      btn("Ảnh bìa", function () { saveCover(it); }, !(it && it.cover)),
      btn("Phụ đề .srt", function () { saveSubs(it); }, !(it && it.subtitles.length), it && !it.subtitles.length ? "Video này không có phụ đề" : null),
      btn("🔗 Chép link", function () { copyLink(it); }),
    ]));
    return out;
  }

  // ---- tab Kênh
  function profileItems(handle) {
    var low = handle.toLowerCase();
    var out = [];
    items.forEach(function (x) { if (x.author.toLowerCase() === low) out.push(x); });
    return out.sort(function (a, b) { return b.createTime - a.createTime; });
  }

  function renderChannel() {
    var handle = profileHandle(location.pathname);
    if (!handle) return [h("p", { class: "m", text: "Mở trang cá nhân của 1 tài khoản (tiktok.com/@ten) để xem số liệu kênh." })];
    var list = profileItems(handle);
    if (!list.length) return [h("p", { class: "m", text: "Đang chờ dữ liệu video của @" + handle + ". Cuộn xuống danh sách video để TikTok tải thêm." })];
    var a = T.analytics(list);
    var DAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
    var bestDay = a.days.indexOf(Math.max.apply(null, a.days));
    var out = [
      h("p", { class: "m", text: "Tính trên " + a.count + " video đã tải của @" + handle + " (cuộn thêm để tính nhiều hơn)." }),
      dl([
        ["Tổng lượt xem", T.fmtCount(a.totalPlays)],
        ["Trung vị lượt xem", T.fmtCount(Math.round(a.medianPlays))],
        ["Trung vị lượt thích", T.fmtCount(Math.round(a.medianLikes))],
        ["Tương tác TB", a.avgER.toFixed(2).replace(".", ",") + "%"],
        ["Đăng / tuần", a.perWeek.toFixed(1).replace(".", ",")],
        ["Giờ hay đăng", a.topHours.map(function (x) { return x.hour + "h"; }).join(", ")],
        ["Ngày hay đăng", a.days[bestDay] ? DAYS[bestDay] : ""],
        ["Mới nhất", a.newest ? new Date(a.newest * 1000).toLocaleDateString("vi-VN") : ""],
      ]),
    ];
    if (a.viral.length) {
      out.push(h("h3", { text: "Video nổi bật (≥ 3× trung vị)" }));
      out.push(h("ol", {}, a.viral.map(function (x) {
        return h("li", {}, [h("a", { href: T.videoLink(x), text: (x.desc || "(không có mô tả)").slice(0, 60) }), " · " + T.fmtCount(x.stats.plays) + " xem"]);
      })));
    }
    if (a.topHashtags.length) out.push(dl([["Hashtag hay dùng", a.topHashtags.map(function (t) { return "#" + t.tag + " (" + t.count + ")"; }).join(", ")]]));
    out.push(h("div", { class: "row" }, [
      btn("Xuất CSV", function () { saveText(T.toCSV(list), "tiktok_@" + handle + "_" + T.dayKey(new Date()) + ".csv", "text/csv;charset=utf-8"); }),
      btn("Xuất JSON", function () {
        saveText(JSON.stringify({ account: handle, analytics: a, videos: list }, null, 2), "tiktok_@" + handle + "_" + T.dayKey(new Date()) + ".json", "application/json");
      }),
      btn("⬇ Tải " + Math.min(30, list.length) + " video mới nhất", function () { bulk(list.slice(0, 30)); }, busy),
    ]));
    return out;
  }

  // ---- tab Lọc
  function renderFilter() {
    var kv = h("textarea", { "aria-label": "Từ khoá ẩn video", placeholder: "vd: giảm cân, cá độ, spoiler", value: cfg.tt.kwVideo });
    var kc = h("textarea", { "aria-label": "Từ khoá ẩn bình luận", placeholder: "vd: link bio, inbox", value: cfg.tt.kwComment });
    return [
      h("label", {}, [h("span", { text: "Ẩn video có từ khoá (cách nhau dấu phẩy)" }), kv]),
      h("label", {}, [h("span", { text: "Ẩn bình luận có từ khoá" }), kc]),
      h("div", { class: "row" }, [btn("Lưu bộ lọc", function () {
        cfg.tt.kwVideo = kv.value;
        setTT("kwComment", kc.value);
        kv.blur();
        kc.blur();
        toast("Đã lưu bộ lọc (" + T.parseKeywords(kv.value).length + " từ cho video, " + T.parseKeywords(kc.value).length + " từ cho bình luận).");
      })]),
      h("p", { class: "m", text: "Không phân biệt dấu / hoa thường. Đã ẩn trên trang này: " + hiddenCount.video + " video, " + hiddenCount.comment + " bình luận." }),
    ];
  }

  // ---- tab Thời gian
  function renderTime() {
    var out = [check("Đếm thời gian xem", cfg.tt.timer, function (v) { setTT("timer", v); })];
    var today = (watchStats[T.dayKey(new Date())] || 0) + pendingSec;
    var week = 0;
    for (var i = 0; i < 7; i++) week += watchStats[T.dayKey(new Date(Date.now() - i * 864e5))] || 0;
    week += pendingSec;
    out.push(dl([["Hôm nay", T.fmtDuration(today)], ["7 ngày", T.fmtDuration(week)]]));
    out.push(h("label", { class: "c" }, [h("span", { text: "Nhắc khi xem quá (phút/ngày, 0 = tắt)" }), h("input", {
      type: "number", min: "0", max: "1440", step: "5", value: String(cfg.tt.limitMin), style: "width:80px",
      onchange: function (e) { setTT("limitMin", Number(e.target.value)); },
    })]));
    out.push(h("h3", { text: "Lịch sử xem (" + history.length + "/200, lưu trên máy)" }));
    if (history.length) {
      out.push(h("ol", {}, history.slice(0, 15).map(function (x) {
        return h("li", {}, [h("a", { href: T.videoLink(x), text: (x.author ? "@" + x.author + ": " : "") + (x.desc || x.id).slice(0, 50) })]);
      })));
    } else out.push(h("p", { class: "m", text: "Chưa có. Video xem trên 3 giây sẽ được ghi lại." }));
    out.push(h("div", { class: "row" }, [
      btn("Xuất lịch sử", function () { saveText(JSON.stringify(history, null, 2), "tiktok_lich-su_" + T.dayKey(new Date()) + ".json", "application/json"); }, !history.length),
      btn("Xoá lịch sử", function () {
        history = [];
        chrome.storage.local.set({ ttHistory: [] });
        render(true);
      }, !history.length),
    ]));
    return out;
  }

  // ------------------------------------------------------------------ hành động

  function download() {
    if (busy) return;
    var list = videos();
    var i = pickVideo(list);
    var ci = currentIndex(list);
    var v = list[i >= 0 ? i : ci];
    var it = v ? itemFor(v) : null;
    var urls = [];
    if (i >= 0) urls.push(list[i].src);
    if (it) urls = urls.concat(it.video);
    if (!urls.length) {
      toast(it && it.images.length ? "Đây là bài ảnh – mở ⚙ › Video › Ảnh để tải." : "Chưa thấy video tải được. Bấm mở video (cho phát) rồi bấm Tải lại.");
      return;
    }
    var who = identify(location.pathname, linksNear(v.el));
    var name = fileName(who.author || (it && it.author), who.id || (it && it.id), new Date());
    busy = true;
    dlBtn.setAttribute("aria-busy", "true");
    toast("Đang tải video…", 60000);
    saveFrom(urls, name, 30000)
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

  function saveMusic(it) {
    if (!it || !it.music) return;
    var name = T.assetName(it.author, it.id, "mp3", "nhac");
    toast("Đang tải nhạc…", 30000);
    saveFrom([it.music], name, 1000)
      .then(function () { toast("✅ Đã lưu " + name); })
      .catch(function () { toast("Không tải được nhạc (có thể bị tác giả tắt / bản quyền).", 6000); });
  }

  function imgExt(u) {
    var m = /\.(jpe?g|png|webp)(?:[?~]|$)/i.exec(u);
    return m ? m[1].toLowerCase().replace("jpeg", "jpg") : "jpg";
  }

  function saveImages(it) {
    if (!it || !it.images.length) return;
    toast("Đang tải " + it.images.length + " ảnh…", 30000);
    var p = Promise.resolve(0);
    it.images.forEach(function (u, i) {
      p = p.then(function (ok) {
        return saveFrom([u], T.assetName(it.author, it.id, imgExt(u), "anh" + (i + 1)), 500).then(function () { return ok + 1; }, function () { return ok; });
      });
    });
    p.then(function (ok) { toast(ok ? "✅ Đã lưu " + ok + "/" + it.images.length + " ảnh" : "Không tải được ảnh.", 5000); });
  }

  function saveCover(it) {
    if (!it || !it.cover) return;
    var name = T.assetName(it.author, it.id, imgExt(it.cover), "bia");
    saveFrom([it.cover], name, 500).then(function () { toast("✅ Đã lưu ảnh bìa"); }, function () { toast("Không tải được ảnh bìa."); });
  }

  function saveSubs(it) {
    if (!it || !it.subtitles.length) return;
    var pick = it.subtitles.filter(function (s) { return /^vi/i.test(s.lang); })[0] || it.subtitles[0];
    toast("Đang tải phụ đề…", 20000);
    fetchText(pick.url)
      .then(function (text) {
        var srt = /-->/.test(text) ? T.vttToSrt(text) : "";
        if (!srt) throw new Error("empty");
        saveText(srt, T.assetName(it.author, it.id, "srt", String(pick.lang).replace(/[^\w-]/g, "").slice(0, 10)));
        toast("✅ Đã lưu phụ đề (" + (pick.lang || "?") + ")");
      })
      .catch(function () { toast("Không tải được phụ đề của video này.", 5000); });
  }

  function copyLink(it) {
    var text = it ? T.videoLink(it) : location.href;
    navigator.clipboard.writeText(text).then(function () { toast("Đã chép link"); }, function () { toast(text, 8000); });
  }

  function bulk(list) {
    if (busy) return;
    var vids = list.filter(function (x) { return x.video.length; });
    if (!vids.length) {
      toast("Không có video tải được (bài ảnh / chưa có địa chỉ).");
      return;
    }
    busy = true;
    var done = 0;
    var i = 0;
    (function next() {
      if (i >= vids.length) {
        busy = false;
        toast("✅ Đã gửi " + done + "/" + vids.length + " video vào thư mục Tải xuống / TikTok.", 7000);
        render(true);
        return;
      }
      var x = vids[i++];
      toast("Đang tải " + i + "/" + vids.length + "…", 60000);
      viaDownloads(x.video[0], T.assetName(x.author, x.id, "mp4")).then(function (ok) {
        if (ok) done++;
        setTimeout(next, 1500); // giãn cách – không dồn yêu cầu lên máy chủ TikTok
      });
    })();
  }

  function pipNow() {
    var v = current();
    if (!v || !document.pictureInPictureEnabled) {
      toast("Trình duyệt / video này không hỗ trợ hình trong hình.");
      return;
    }
    v.el.disablePictureInPicture = false;
    var p = document.pictureInPictureElement === v.el ? document.exitPictureInPicture() : v.el.requestPictureInPicture();
    p.catch(function () { toast("Không bật được hình trong hình cho video này."); });
  }

  function drawFrame(el) {
    var c = document.createElement("canvas");
    c.width = el.videoWidth;
    c.height = el.videoHeight;
    c.getContext("2d").drawImage(el, 0, 0);
    return new Promise(function (resolve, reject) {
      try {
        c.toBlob(function (b) { if (b) resolve(b); else reject(new Error("blob")); }, "image/png");
      } catch (e) { reject(e); } // video khác nguồn -> canvas bị khoá
    });
  }

  // Video phát từ máy chủ khác không cho đọc điểm ảnh -> tải lại khung đó ở chế độ CORS (rules.json cho phép) rồi chụp
  function cloneFrame(src, t) {
    return new Promise(function (resolve, reject) {
      var c = document.createElement("video");
      c.crossOrigin = "use-credentials";
      c.muted = true;
      c.preload = "auto";
      var timer = setTimeout(function () { reject(new Error("timeout")); c.removeAttribute("src"); }, 15000);
      c.addEventListener("loadeddata", function () { c.currentTime = t; }, { once: true });
      c.addEventListener("seeked", function () {
        clearTimeout(timer);
        drawFrame(c).then(resolve, reject).finally(function () { c.removeAttribute("src"); c.load(); });
      }, { once: true });
      c.addEventListener("error", function () { clearTimeout(timer); reject(new Error("load")); }, { once: true });
      c.src = src;
    });
  }

  function capture() {
    var v = current();
    if (!v || !v.el.videoWidth) {
      toast("Chưa có video để chụp.");
      return;
    }
    var it = itemFor(v);
    var t = v.el.currentTime;
    var name = T.assetName(it ? it.author : "", it ? it.id : "", "png", "giay" + Math.floor(t));
    drawFrame(v.el)
      .catch(function () {
        if (!/^https:/i.test(v.src)) throw new Error("src");
        return cloneFrame(v.src, t);
      })
      .then(function (b) {
        saveBlob(b, name);
        toast("📸 Đã lưu " + name);
      })
      .catch(function () { toast("Không chụp được video này (TikTok chặn đọc hình). Thử bật ⚙ › Âm thanh › nâng cao rồi F5.", 6000); });
  }

  function clickFirst(sels) {
    for (var i = 0; i < sels.length; i++) {
      var el = document.querySelector(sels[i]);
      if (el && !el.disabled && el.getBoundingClientRect().width > 0) {
        el.click();
        return true;
      }
    }
    return false;
  }

  /** Chuyển video: nút mũi tên của TikTok (trang video / bảng tin), không có thì cuộn + phím mũi tên. */
  function go(dir) {
    var ok = dir > 0
      ? clickFirst(["button[data-e2e='arrow-right']", "button[data-e2e='video-switch-next']", "[data-e2e='arrow-down']", "button[data-e2e='arrow-down']"])
      : clickFirst(["button[data-e2e='arrow-left']", "button[data-e2e='video-switch-prev']", "[data-e2e='arrow-up']", "button[data-e2e='arrow-up']"]);
    if (ok) return;
    var key = dir > 0 ? "ArrowDown" : "ArrowUp";
    document.dispatchEvent(new KeyboardEvent("keydown", { key: key, code: key, bubbles: true }));
    window.scrollBy({ top: dir * window.innerHeight * 0.85, behavior: "smooth" });
  }

  function openAnon() {
    var hd = profileHandle(location.pathname);
    if (!hd || !site) return;
    window.open(site + "/mang-xa-hoi?tiktok=" + encodeURIComponent(hd), "_blank", "noopener");
  }

  // ------------------------------------------------------------------ âm thanh (Web Audio trên máy)

  var actx = null;
  var actxFailed = false;
  var chains = new WeakMap();
  var chainList = [];

  function audioChain(el) {
    if (!cfg.ttAudio) return null;
    if (chains.has(el)) return chains.get(el);
    var src = el.currentSrc || el.src || "";
    var corsOk = el.crossOrigin && el.getAttribute("data-td-cors") === "1";
    // nguồn khác tên miền mà không ở chế độ CORS -> Web Audio chỉ ra im lặng: không động vào
    if (!corsOk && !/^blob:/i.test(src)) {
      actxFailed = true;
      return null;
    }
    try {
      if (!actx) actx = new AudioContext();
      var node = actx.createMediaElementSource(el);
      var pre = actx.createGain();
      var filters = T.BANDS.map(function (f, i) {
        var b = actx.createBiquadFilter();
        b.type = i === 0 ? "lowshelf" : i === T.BANDS.length - 1 ? "highshelf" : "peaking";
        b.frequency.value = f;
        b.Q.value = 1.4;
        return b;
      });
      var boost = actx.createGain();
      var pan = actx.createStereoPanner();
      var comp = actx.createDynamicsCompressor();
      var chain = [node, pre].concat(filters, [boost, pan, comp, actx.destination]);
      for (var i = 0; i < chain.length - 1; i++) chain[i].connect(chain[i + 1]);
      var c = { pre: pre, filters: filters, boost: boost, pan: pan, comp: comp };
      chains.set(el, c);
      chainList.push(c);
      tuneChain(c);
      return c;
    } catch (e) {
      chains.set(el, null);
      actxFailed = true;
      return null;
    }
  }

  function tuneChain(c) {
    var g = T.eqGains(cfg.tt.eq, cfg.tt.eqCustom);
    var now = actx.currentTime;
    c.filters.forEach(function (f, i) { f.gain.setTargetAtTime(g[i], now, 0.03); });
    c.pre.gain.setTargetAtTime(Math.pow(10, T.preamp(g) / 20), now, 0.03);
    c.boost.gain.setTargetAtTime(cfg.tt.boost / 100, now, 0.03);
    var lim = cfg.tt.limiter;
    c.comp.threshold.value = lim ? -6 : 0;
    c.comp.knee.value = lim ? 4 : 0;
    c.comp.ratio.value = lim ? 20 : 1;
    c.comp.attack.value = 0.003;
    c.comp.release.value = 0.25;
    if (!cfg.tt.d8) c.pan.pan.setTargetAtTime(0, now, 0.05);
  }

  var angle = 0;
  setInterval(function () {
    if (!actx || !cfg.tt.d8 || !chainList.length) return;
    angle += 0.05;
    var p = Math.sin(angle) * 0.8;
    chainList.forEach(function (c) { c.pan.pan.setTargetAtTime(p, actx.currentTime, 0.05); });
  }, 50);

  // Trình duyệt chỉ cho phát âm thanh Web Audio sau khi bạn bấm / gõ trên trang
  ["pointerdown", "keydown"].forEach(function (ev) {
    document.addEventListener(ev, function () { if (actx && actx.state === "suspended") actx.resume(); }, true);
  });

  // ------------------------------------------------------------------ áp dụng cài đặt lên trang

  var styleEl = null;
  var CLEAN = [
    "[data-e2e='video-desc']", "[data-e2e='video-author-avatar']", "[data-e2e='browser-nickname']", "[data-e2e='video-music']",
    "[class*='DivVideoInfoContainer']", "[class*='DivMediaCardOverlayBottom']", "[class*='DivActionItemContainer']",
  ];
  function ensureStyle() {
    if (styleEl && styleEl.isConnected) return;
    styleEl = document.createElement("style");
    styleEl.textContent =
      CLEAN.map(function (s) { return "html.td-clean " + s; }).join(",") + "{opacity:0!important;pointer-events:none!important;transition:opacity .2s}" +
      "[data-td-hide='1']{display:none!important}";
    (document.head || document.documentElement).appendChild(styleEl);
  }

  var speedTouched = false;
  var sessionOn = false;

  function applyVideos() {
    var list = document.querySelectorAll("video");
    var sp = cfg.tt.speed;
    for (var i = 0; i < list.length; i++) {
      var v = list[i];
      if ((sp !== 1 || speedTouched) && Math.abs(v.playbackRate - sp) > 0.01) v.playbackRate = sp;
      if (cfg.tt.pip) {
        v.disablePictureInPicture = false;
        v.setAttribute("autopictureinpicture", "");
      }
      if (cfg.ttAudio && !v.paused) {
        var c = audioChain(v);
        if (c && actx && actx.state === "suspended") actx.resume();
      }
    }
    speedTouched = sp !== 1;
  }

  function applyAll() {
    ensureStyle();
    document.documentElement.classList.toggle("td-clean", cfg.tt.clean);
    applyVideos();
    if (actx) chainList.forEach(tuneChain);
    if (cfg.tt.pip !== sessionOn) setupSession();
  }

  function setupSession() {
    sessionOn = cfg.tt.pip;
    if (!("mediaSession" in navigator)) return;
    var set = function (action, fn) {
      try { navigator.mediaSession.setActionHandler(action, fn); } catch (e) { /* trình duyệt chưa hỗ trợ */ }
    };
    set("nexttrack", function () { go(1); });
    set("previoustrack", function () { go(-1); });
    set("enterpictureinpicture", cfg.tt.pip ? function () {
      var v = current();
      if (v) v.el.requestPictureInPicture().catch(function () { /* bỏ qua */ });
    } : null);
  }

  // Đang hình trong hình mà TikTok chuyển sang video khác -> đưa video mới vào khung
  document.addEventListener("playing", function (e) {
    var el = e.target;
    if (!el || el.tagName !== "VIDEO") return;
    if (cfg.tt.speed !== 1 && Math.abs(el.playbackRate - cfg.tt.speed) > 0.01) el.playbackRate = cfg.tt.speed;
    if (cfg.ttAudio) audioChain(el);
    var pip = document.pictureInPictureElement;
    if (cfg.tt.pip && pip && pip !== el && pip.tagName === "VIDEO") el.requestPictureInPicture().catch(function () { /* bỏ qua */ });
  }, true);

  // ------------------------------------------------------------------ bộ lọc từ khoá

  var hiddenCount = { video: 0, comment: 0 };
  var VIDEO_BOX = "[data-e2e='recommend-list-item-container'],[class*='DivItemContainer'],[data-e2e='user-post-item'],[data-e2e='search_top-item'],[data-e2e='search_video-item']";
  var COMMENT_BOX = "[class*='DivCommentItemContainer'],[class*='DivCommentObjectWrapper']";

  function runFilter() {
    var kv = T.parseKeywords(cfg.tt.kwVideo);
    var kc = T.parseKeywords(cfg.tt.kwComment);
    var marked = document.querySelectorAll("[data-td-hide='1']");
    if (!kv.length && !kc.length) {
      for (var m = 0; m < marked.length; m++) marked[m].removeAttribute("data-td-hide");
      hiddenCount = { video: 0, comment: 0 };
      return;
    }
    var count = { video: 0, comment: 0 };
    var cur = current();
    var skip = false;
    var scan = function (sel, kws, kind) {
      var els = document.querySelectorAll(sel);
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        // chỉ ô trong cùng (khung bọc nhiều video / bình luận thì bỏ qua, kẻo ẩn cả danh sách)
        var hit = kws.length && !el.querySelector(sel) ? T.matchKeyword(el.textContent || "", kws) : "";
        if (hit) {
          if (el.getAttribute("data-td-hide") !== "1") {
            if (kind === "video" && cur && el.contains(cur.el)) {
              cur.el.pause();
              skip = true;
            }
            el.setAttribute("data-td-hide", "1");
          }
          count[kind]++;
        } else if (el.getAttribute("data-td-hide") === "1") el.removeAttribute("data-td-hide");
      }
    };
    scan(VIDEO_BOX, kv, "video");
    scan(COMMENT_BOX, kc, "comment");
    hiddenCount = count;
    if (skip) go(1);
  }

  // ------------------------------------------------------------------ thời gian xem + lịch sử (chrome.storage.local, trên máy)

  var watchStats = {};
  var history = [];
  var pendingSec = 0;
  var lastFlush = Date.now();
  var curId = "";
  var curSec = 0;
  var curLogged = false;
  var lastRemind = 0;

  chrome.storage.local.get({ ttWatch: {}, ttHistory: [] }, function (v) {
    watchStats = v.ttWatch && typeof v.ttWatch === "object" ? v.ttWatch : {};
    history = Array.isArray(v.ttHistory) ? v.ttHistory : [];
  });

  function flushWatch(force) {
    if (!pendingSec && !force) return;
    var add = pendingSec;
    pendingSec = 0;
    lastFlush = Date.now();
    watchStats = T.addWatch(watchStats, add, new Date(), 30);
    chrome.storage.local.set({ ttWatch: watchStats, ttHistory: history });
  }

  function tickWatch() {
    if (!cfg.tt.timer) return;
    var v = current();
    if (!v || v.paused || v.el.ended || v.el.readyState < 3) return;
    if (document.visibilityState !== "visible" && !cfg.ttBgPlay) return;
    pendingSec++;
    var it = itemFor(v);
    var id = it ? it.id : identify(location.pathname, linksNear(v.el)).id || pageVideoId(location.pathname);
    if (id !== curId) {
      curId = id;
      curSec = 0;
      curLogged = false;
    }
    curSec++;
    if (id && !curLogged && curSec >= 3) {
      curLogged = true;
      history = T.pushHistory(history, { id: id, author: it ? it.author : "", desc: it ? it.desc.slice(0, 120) : "", at: Date.now() }, 200);
    }
    if (Date.now() - lastFlush > 15000) flushWatch();
    var limit = cfg.tt.limitMin * 60;
    if (limit > 0 && Date.now() - lastRemind > 600000) {
      var today = (watchStats[T.dayKey(new Date())] || 0) + pendingSec;
      if (today >= limit) {
        lastRemind = Date.now();
        toast("⏰ Hôm nay bạn đã xem TikTok " + T.fmtDuration(today) + " (mức đặt: " + cfg.tt.limitMin + " phút). Nghỉ mắt chút nhé!", 9000);
      }
    }
  }
  window.addEventListener("pagehide", function () { flushWatch(); });

  // ------------------------------------------------------------------ tự dừng khi tab khác phát tiếng

  var pausedByUs = null;
  function fade(el, to, ms, done) {
    var from = el.volume;
    var start = performance.now();
    (function step(t) {
      var k = Math.min(1, (t - start) / ms);
      el.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k < 1) requestAnimationFrame(step);
      else if (done) done();
    })(start);
  }

  // Điều khiển từ biểu tượng tiện ích (popup) / phím tắt: trạng thái trang, tải video, mở bảng công cụ
  chrome.runtime.onMessage.addListener(function (msg, _sender, reply) {
    if (!msg || msg.type !== "tt-ui") return false;
    build();
    var v = current();
    var it = v ? itemFor(v) : null;
    if (msg.action === "download") download();
    else if (msg.action === "tools") togglePanel(true);
    else if (msg.action === "toggle-tools") togglePanel();
    reply({
      ok: true,
      video: !!v,
      author: it ? it.author : v ? identify(location.pathname, linksNear(v.el)).author : "",
      desc: it ? it.desc.slice(0, 80) : "",
      profile: profileHandle(location.pathname),
      canDownload: cfg.ttDownload,
    });
    return false;
  });

  chrome.runtime.onMessage.addListener(function (msg) {
    if (!msg) return;
    if (msg.type === "tt-download-failed") toast("Tải bị gián đoạn. Tải lại trang (F5) rồi thử lại.", 6000);
    if (msg.type !== "tt-other-audio" || !cfg.tt.autoPause) return;
    var v = current();
    if (msg.playing && v && !v.paused) {
      var vol = v.el.volume;
      pausedByUs = { el: v.el, vol: vol };
      fade(v.el, 0, 300, function () { v.el.pause(); v.el.volume = vol; });
    } else if (!msg.playing && pausedByUs && pausedByUs.el.isConnected) {
      var p = pausedByUs;
      pausedByUs = null;
      p.el.volume = 0;
      p.el.play().then(function () { fade(p.el, p.vol, 400); }, function () { p.el.volume = p.vol; });
    }
  });

  // ------------------------------------------------------------------ vòng lặp + cài đặt

  function refresh() {
    build();
    if (!root) return;
    var list = videos();
    dlBtn.hidden = !(cfg.ttButtons && cfg.ttDownload && list.some(function (v) { return v.area > 0; }));
    anonBtn.hidden = !(cfg.ttButtons && site && profileHandle(location.pathname));
    toolBtn.hidden = !cfg.ttButtons;
  }

  var lastUrl = "";
  setInterval(function () {
    applyVideos();
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      if (tab === "video" || tab === "channel") render();
    }
  }, 500);
  setInterval(function () {
    refresh();
    tickWatch();
    runFilter();
  }, 1000);
  setInterval(function () {
    if (tab === "video" || tab === "channel" || tab === "time") render();
  }, 3000);

  chrome.storage.sync.get({ ttDownload: true, ttButtons: false, ttAudio: false, ttBgPlay: false, tt: {} }, function (v) {
    cfg.ttDownload = v.ttDownload !== false;
    cfg.ttButtons = v.ttButtons === true;
    cfg.ttAudio = v.ttAudio === true;
    cfg.ttBgPlay = v.ttBgPlay === true;
    cfg.tt = T.normSettings(v.tt);
    applyAll();
    refresh();
  });
  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area !== "sync") return;
    if (changes.ttDownload) cfg.ttDownload = changes.ttDownload.newValue !== false;
    if (changes.ttButtons) cfg.ttButtons = changes.ttButtons.newValue === true;
    if (changes.ttAudio) cfg.ttAudio = changes.ttAudio.newValue === true;
    if (changes.ttBgPlay) cfg.ttBgPlay = changes.ttBgPlay.newValue === true;
    if (changes.tt) cfg.tt = T.normSettings(changes.tt.newValue);
    applyAll();
    refresh();
  });

  readRehydration();
  document.addEventListener("visibilitychange", refresh);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { readRehydration(); refresh(); });
  else refresh();
})();
