/*
 * Ẩn danh – Website của Trọng Đại · hook.js (chạy TRONG trang Instagram / Facebook, world MAIN, document_start).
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

  function siteOf(host) {
    host = String(host || "").toLowerCase();
    if (host === "instagram.com" || /\.instagram\.com$/.test(host)) return "instagram";
    if (host === "facebook.com" || /\.facebook\.com$/.test(host)) return "facebook";
    return null;
  }

  /**
   * Yêu cầu có phải "báo đã xem story" không. Trả mã quy tắc ("ig-story" | "fb-story") hoặc null.
   * host: tên miền trang đang mở. url / body: của yêu cầu (body đã đổi sang chuỗi). cfg: { igStory, fbStory }.
   */
  function match(host, url, body, cfg) {
    cfg = cfg || {};
    var site = siteOf(host);
    var u = String(url || "");
    var b = String(body || "").slice(0, MAX_BODY);
    if (site === "instagram" && cfg.igStory !== false && (IG_BODY.test(b) || IG_URL.test(u))) return "ig-story";
    if (site === "facebook" && cfg.fbStory !== false && FB_BODY.test(b)) return "fb-story";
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

  var api = { match: match, bodyText: bodyText, siteOf: siteOf };
  if (typeof module === "object" && module && module.exports) {
    module.exports = api; // kiểm thử (Node) – không cài hook
    return;
  }
  if (typeof window === "undefined" || window.__tdAnDanhOn) return;
  Object.defineProperty(window, "__tdAnDanhOn", { value: true });

  // ------------------------------------------------------------------ cài hook trong trang
  // Mặc định BẬT ngay từ đầu (document_start) – cấu hình thật từ popup tới ngay sau qua sự kiện.
  var cfg = { igStory: true, fbStory: true };
  var host = location.hostname;

  document.addEventListener("tdandanh:config", function (e) {
    try {
      var c = JSON.parse(String(e.detail || "{}"));
      cfg = { igStory: c.igStory !== false, fbStory: c.fbStory !== false };
    } catch (err) { /* bỏ qua */ }
  });

  function blocked(rule) {
    document.dispatchEvent(new CustomEvent("tdandanh:blocked", { detail: rule }));
  }

  // fetch
  var origFetch = window.fetch;
  if (typeof origFetch === "function") {
    window.fetch = function (input, init) {
      var self = this;
      var args = arguments;
      var url = typeof input === "string" ? input : input && input.url ? input.url : String(input);
      var body = init && init.body !== undefined ? Promise.resolve(bodyText(init.body))
        : typeof Request !== "undefined" && input instanceof Request ? input.clone().text().catch(function () { return ""; })
        : Promise.resolve("");
      return body.then(function (text) {
        var rule = match(host, url, text, cfg);
        if (rule) {
          blocked(rule);
          // Trả "thành công" giả để trang không báo lỗi / gửi lại
          return new Response('{"data":{},"status":"ok"}', { status: 200, headers: { "content-type": "application/json" } });
        }
        return origFetch.apply(self, args);
      });
    };
  }

  // XMLHttpRequest
  var XHR = window.XMLHttpRequest && window.XMLHttpRequest.prototype;
  if (XHR) {
    var urls = new WeakMap();
    var origOpen = XHR.open;
    var origSend = XHR.send;
    XHR.open = function (method, url) {
      urls.set(this, String(url));
      return origOpen.apply(this, arguments);
    };
    XHR.send = function (body) {
      var rule = match(host, urls.get(this), bodyText(body), cfg);
      if (rule) {
        blocked(rule);
        return undefined; // không gửi đi
      }
      return origSend.apply(this, arguments);
    };
  }

  // navigator.sendBeacon
  if (navigator.sendBeacon) {
    var origBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (url, data) {
      var rule = match(host, url, bodyText(data), cfg);
      if (rule) {
        blocked(rule);
        return true;
      }
      return origBeacon(url, data);
    };
  }

  document.dispatchEvent(new CustomEvent("tdandanh:ready"));
})();
