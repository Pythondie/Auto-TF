/*
 * Ẩn danh – Website của Trọng Đại · hook.js (chạy TRONG trang Instagram / Facebook / TikTok, world MAIN, document_start).
 *
 * Cách hoạt động: khi bạn xem story, trang web gửi thêm 1 yêu cầu riêng lên máy chủ để báo "tài khoản này đã xem".
 * Tệp này bọc fetch / XMLHttpRequest / sendBeacon của trang: yêu cầu nào là "báo đã xem story" thì KHÔNG gửi đi
 * (story vẫn tải và xem bình thường). Mọi yêu cầu khác đi qua nguyên vẹn.
 * Không đọc, không lưu, không gửi dữ liệu của bạn đi đâu cả – tiện ích không có máy chủ.
 */
(function () {
  "use strict";

  // ------------------------------------------------------------------ quy tắc (hàm thuần – có kiểm thử)
  var MAX_BODY = 20000;

  // Instagram: GraphQL PolarisStoriesV3SeenMutation (biến viewSeenAt) hoặc REST /api/v1/stories/reel/seen
  var IG_BODY = /(?:Stor(?:y|ies)|Reel)[A-Za-z0-9]*SeenMutation|viewSeenAt|reelMediaSeen/;
  var IG_URL = /\/api\/v1\/stories\/reel\/seen(?:[/?#]|$)/;
  // Facebook: GraphQL storiesUpdateSeenStateMutation
  var FB_BODY = /stor(?:y|ies)UpdateSeenState/i;
  // TikTok (chỉ yêu cầu POST): báo đã xem story (story/view, story/sec) – và tuỳ chọn: thống kê lượt xem video
  var TT_STORY = /\/(?:tiktok\/(?:v1\/)?story\/view|api\/(?:[^/?#]+\/)?story\/(?:view|sec))(?:[/?#]|$)/i;
  var TT_STATS = /\/(?:aweme\/v1\/aweme\/stats|api\/item\/stats)(?:[/?#]|$)/i;

  function siteOf(host) {
    host = String(host || "").toLowerCase();
    if (host === "instagram.com" || /\.instagram\.com$/.test(host)) return "instagram";
    if (host === "facebook.com" || /\.facebook\.com$/.test(host)) return "facebook";
    if (host === "tiktok.com" || /\.tiktok\.com$/.test(host)) return "tiktok";
    return null;
  }

  /** Đường dẫn của yêu cầu nếu nó gửi tới TikTok (đường dẫn tương đối = cùng trang); gửi đi chỗ khác -> null. */
  function tiktokPath(url) {
    var u = String(url || "");
    var m = /^(?:https?:)?\/\/([^/?#]+)(.*)$/i.exec(u);
    if (!m) return u.charAt(0) === "/" ? u : "/" + u;
    var h = m[1].toLowerCase().replace(/:\d+$/, "");
    return /(?:^|\.)tiktok\.com$|(?:^|\.)tiktokv\.com$/.test(h) ? m[2] || "/" : null;
  }

  /**
   * Yêu cầu có phải "báo đã xem" không. Trả mã quy tắc ("ig-story" | "fb-story" | "tt-story" | "tt-stats") hoặc null.
   * host: tên miền trang đang mở. url / body: của yêu cầu (body đã đổi sang chuỗi). method: GET / POST...
   * cfg: { igStory, fbStory, ttStory, ttStats } (thiếu = bật).
   */
  function match(host, url, body, cfg, method) {
    cfg = cfg || {};
    var site = siteOf(host);
    var u = String(url || "");
    var b = String(body || "").slice(0, MAX_BODY);
    if (site === "instagram" && cfg.igStory !== false && (IG_BODY.test(b) || IG_URL.test(u))) return "ig-story";
    if (site === "facebook" && cfg.fbStory !== false && FB_BODY.test(b)) return "fb-story";
    if (site === "tiktok" && String(method || "GET").toUpperCase() === "POST") {
      var path = tiktokPath(u);
      if (path === null) return null;
      path = path.split(/[?#]/)[0];
      if (cfg.ttStory !== false && TT_STORY.test(path)) return "tt-story";
      if (cfg.ttStats !== false && TT_STATS.test(path)) return "tt-stats";
    }
    return null;
  }

  /** Thân yêu cầu -> chuỗi để so khớp (chuỗi, URLSearchParams, FormData, ArrayBuffer / TypedArray). Blob / stream -> "". */
  function bodyText(body) {
    try {
      if (body === null || body === undefined) return "";
      if (typeof body === "string") return body;
      if (typeof URLSearchParams !== "undefined" && body instanceof URLSearchParams) return body.toString();
      if (typeof FormData !== "undefined" && body instanceof FormData) {
        var out = "";
        body.forEach(function (v, k) { if (typeof v === "string") out += k + "=" + v + "&"; });
        return out;
      }
      if (typeof ArrayBuffer !== "undefined" && (body instanceof ArrayBuffer || ArrayBuffer.isView(body))) {
        return new TextDecoder().decode(body).slice(0, MAX_BODY);
      }
    } catch (e) { /* không đọc được -> coi như rỗng */ }
    return "";
  }

  // Phản hồi của TikTok có danh sách video (để tải MP3 / ảnh, xem thông tin, số liệu kênh) – chỉ ĐỌC, không sửa
  var TT_ITEMS = /^\/api\/(?:[a-z_]+\/)*(?:item_list|item\/detail|search\/[a-z_/]*|recommend\/[a-z_/]*|related\/[a-z_/]*|preload\/[a-z_/]*)\/?$/i;

  /** Có nên đọc phản hồi này để lấy dữ liệu video không (chỉ API TikTok có danh sách video). */
  function wantItems(host, url) {
    if (siteOf(host) !== "tiktok") return false;
    var path = tiktokPath(url);
    return path !== null && TT_ITEMS.test(path.split(/[?#]/)[0]);
  }

  /** Phản hồi "thành công" giả theo từng trang (để trang không báo lỗi / gửi lại). */
  function fakeBody(site) {
    return site === "tiktok" ? '{"status_code":0,"statusCode":0,"status_msg":""}' : '{"data":{},"status":"ok"}';
  }

  var api = { match: match, bodyText: bodyText, siteOf: siteOf, tiktokPath: tiktokPath, fakeBody: fakeBody, wantItems: wantItems };
  if (typeof module === "object" && module && module.exports) {
    module.exports = api; // kiểm thử (Node) – không cài hook
    return;
  }
  if (typeof window === "undefined" || window.__tdAnDanhOn) return;
  Object.defineProperty(window, "__tdAnDanhOn", { value: true });

  // ------------------------------------------------------------------ cài hook trong trang
  // Mặc định BẬT ngay từ đầu (document_start) – cấu hình thật từ popup tới ngay sau qua sự kiện.
  var cfg = { igStory: true, fbStory: true, ttStory: true, ttStats: true, ttBgPlay: false, ttAudio: false };
  var host = location.hostname;
  var FAKE = fakeBody(siteOf(host));

  document.addEventListener("tdandanh:config", function (e) {
    try {
      var c = JSON.parse(String(e.detail || "{}"));
      cfg = {
        igStory: c.igStory !== false, fbStory: c.fbStory !== false, ttStory: c.ttStory !== false, ttStats: c.ttStats !== false,
        ttBgPlay: c.ttBgPlay === true, ttAudio: c.ttAudio === true,
      };
    } catch (err) { /* bỏ qua */ }
  });

  function blocked(rule) {
    document.dispatchEvent(new CustomEvent("tdandanh:blocked", { detail: rule }));
  }

  // Gửi nguyên văn phản hồi có danh sách video sang tiktok.js (chuỗi – sự kiện giữa 2 "thế giới" chỉ chở được chuỗi)
  function shareItems(text) {
    if (typeof text === "string" && text.length > 20 && text.length < 4e6) {
      document.dispatchEvent(new CustomEvent("tdandanh:items", { detail: text }));
    }
  }

  var isTikTok = siteOf(host) === "tiktok";
  if (isTikTok && typeof Document !== "undefined" && typeof window.addEventListener === "function") {
    // Phát nền: trang không biết bạn đã chuyển tab / thu nhỏ -> không tự dừng video
    var realHidden = Object.getOwnPropertyDescriptor(Document.prototype, "hidden");
    var realState = Object.getOwnPropertyDescriptor(Document.prototype, "visibilityState");
    if (realHidden && realState && realHidden.get && realState.get) try {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        get: function () { return cfg.ttBgPlay ? false : realHidden.get.call(document); },
      });
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: function () { return cfg.ttBgPlay ? "visible" : realState.get.call(document); },
      });
    } catch (e) { /* trình duyệt không cho -> bỏ qua */ }
    var stopHide = function (e) {
      // chỉ sự kiện của cả trang (không đụng blur của ô nhập liệu)
      if (cfg.ttBgPlay && e.isTrusted && (e.target === document || e.target === window)) e.stopImmediatePropagation();
    };
    window.addEventListener("visibilitychange", stopHide, true);
    window.addEventListener("blur", stopHide, true);
    window.addEventListener("pagehide", stopHide, true);

    // Âm thanh nâng cao (bộ cân bằng, tăng âm lượng, 8D): video phải tải ở chế độ CORS, nếu không Web Audio chỉ ra im lặng.
    // Chỉ khi bạn bật; video nào tải lỗi ở chế độ này thì tự tải lại bình thường (không bao giờ làm hỏng việc xem).
    var origCreate = document.createElement;
    if (typeof origCreate === "function") document.createElement = function (tag) {
      var el = origCreate.apply(this, arguments);
      try {
        if (cfg.ttAudio && String(tag).toLowerCase() === "video") {
          el.crossOrigin = "use-credentials"; // kèm cookie như trình phát; rules.json trả header CORS khớp
          el.setAttribute("data-td-cors", "1");
        }
      } catch (e) { /* bỏ qua */ }
      return el;
    };
    document.addEventListener("error", function (e) {
      var el = e.target;
      if (!el || el.tagName !== "VIDEO" || el.getAttribute("data-td-cors") !== "1") return;
      el.setAttribute("data-td-cors", "0");
      el.removeAttribute("crossorigin");
      try { el.load(); } catch (err) { /* bỏ qua */ }
    }, true);
  }

  // fetch
  var origFetch = window.fetch;
  if (typeof origFetch === "function") {
    window.fetch = function (input, init) {
      var self = this;
      var args = arguments;
      var isReq = typeof Request !== "undefined" && input instanceof Request;
      var url = typeof input === "string" ? input : input && input.url ? input.url : String(input);
      var method = (init && init.method) || (isReq ? input.method : "GET");
      var body = init && init.body !== undefined ? Promise.resolve(bodyText(init.body))
        : isReq ? input.clone().text().catch(function () { return ""; })
        : Promise.resolve("");
      return body.then(function (text) {
        var rule = match(host, url, text, cfg, method);
        if (rule) {
          blocked(rule);
          // Trả "thành công" giả để trang không báo lỗi / gửi lại
          return new Response(FAKE, { status: 200, headers: { "content-type": "application/json" } });
        }
        var p = origFetch.apply(self, args);
        if (wantItems(host, url)) {
          p.then(function (r) {
            if (r && r.ok) r.clone().text().then(shareItems, function () { /* bỏ qua */ });
          }, function () { /* lỗi mạng: trang tự xử lý */ });
        }
        return p;
      });
    };
  }

  // XMLHttpRequest
  var XHR = window.XMLHttpRequest && window.XMLHttpRequest.prototype;
  if (XHR) {
    var reqs = new WeakMap();
    var origOpen = XHR.open;
    var origSend = XHR.send;
    XHR.open = function (method, url) {
      reqs.set(this, { method: String(method || "GET"), url: String(url) });
      return origOpen.apply(this, arguments);
    };
    XHR.send = function (body) {
      var r = reqs.get(this) || {};
      var rule = match(host, r.url, bodyText(body), cfg, r.method);
      if (rule) {
        blocked(rule);
        return undefined; // không gửi đi
      }
      if (wantItems(host, r.url)) {
        var xhr = this;
        xhr.addEventListener("load", function () {
          try {
            if (xhr.status === 200 && (xhr.responseType === "" || xhr.responseType === "text")) shareItems(xhr.responseText);
            else if (xhr.status === 200 && xhr.responseType === "json" && xhr.response) shareItems(JSON.stringify(xhr.response));
          } catch (e) { /* bỏ qua */ }
        });
      }
      return origSend.apply(this, arguments);
    };
  }

  // navigator.sendBeacon
  if (navigator.sendBeacon) {
    var origBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (url, data) {
      var rule = match(host, url, bodyText(data), cfg, "POST");
      if (rule) {
        blocked(rule);
        return true;
      }
      return origBeacon(url, data);
    };
  }

  document.dispatchEvent(new CustomEvent("tdandanh:ready"));
})();
