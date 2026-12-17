/*
 * Diejj134 (Ẩn danh – Website của Trọng Đại) · hook.js (chạy TRONG trang Instagram / Facebook / Messenger / TikTok, world MAIN,
 * document_start).
 *
 * Cách hoạt động: khi bạn xem story / mở tin nhắn, trang web gửi thêm 1 yêu cầu riêng lên máy chủ để báo "đã xem".
 * Tệp này bọc fetch / XMLHttpRequest / sendBeacon / WebSocket của trang: yêu cầu nào CHỈ là "báo đã xem" thì KHÔNG gửi
 * đi (nội dung vẫn tải và xem bình thường). Mọi yêu cầu khác đi qua nguyên vẹn. Thêm:
 *  - hỏi lại trước khi thả cảm xúc / trả lời story (việc đó làm lộ tên bạn);
 *  - bỏ mã theo dõi khỏi link (fbclid, igsh, _t, _r…) khi bấm / sao chép, mở thẳng link ngoài không qua l.facebook.com.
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

  // Tin nhắn (Beta). Facebook / Messenger: tác vụ Lightspeed 21 (mang last_read_watermark_ts), 72, 235 chỉ gửi khi mở
  // cuộc trò chuyện CHƯA đọc (đo thực tế 09/2026). Instagram: chưa có số đo -> chỉ nhận theo trường last_read_watermark_ts.
  var READ_LABELS = ["21", "72", "235"];
  var DM_URL = /\/api\/v1\/direct_v2\/threads\/[^/?#]+\/items\/[^/?#]+\/seen(?:[/?#]|$)|\/ajax\/mercury\/(?:change_read_status|mark_seen)\.php/;
  var DM_BODY = /Mark[A-Za-z0-9]*(?:Read|Seen)[A-Za-z0-9]*Mutation|MarkThreadAsRead|markThreadRead|[A-Za-z0-9]*Typing(?:Indicator)?[A-Za-z0-9]*Mutation/;
  // Thả cảm xúc / trả lời story (lộ tên) -> hỏi lại. Chỉ mutation có chữ Story/Stories + Like/React/Reply/Lwr/Emoji.
  var REACT_BODY = /Stor(?:y|ies)[A-Za-z0-9]*(?:Like|Reaction|React|Reply|Lwr|Emoji)[A-Za-z0-9]*Mutation/i;
  var REACT_URL = /\/api\/v1\/(?:direct_v2\/threads\/broadcast\/(?:reel_share|reel_react|story_reaction)|story_interactions\/send_story_like)(?:[/?#]|$)/;

  function siteOf(host) {
    host = String(host || "").toLowerCase();
    if (host === "instagram.com" || /\.instagram\.com$/.test(host)) return "instagram";
    if (host === "facebook.com" || /\.facebook\.com$/.test(host)) return "facebook";
    if (host === "messenger.com" || /\.messenger\.com$/.test(host)) return "facebook";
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
    if (site === "instagram" && cfg.igDm === true && (DM_URL.test(u) || DM_BODY.test(b))) return "ig-msg";
    if (site === "facebook" && cfg.fbDm === true && (DM_URL.test(u) || DM_BODY.test(b))) return "fb-msg";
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
        // chỉ đọc phần đầu: gói tải ảnh / video lên có thể nặng vài MB, giải mã cả gói mỗi lần làm trang giật
        var bytes = ArrayBuffer.isView(body) ? new Uint8Array(body.buffer, body.byteOffset, Math.min(body.byteLength, MAX_BODY))
          : new Uint8Array(body, 0, Math.min(body.byteLength, MAX_BODY));
        return new TextDecoder().decode(bytes);
      }
    } catch (e) { /* không đọc được -> coi như rỗng */ }
    return "";
  }

  /** Yêu cầu thả cảm xúc / trả lời story (sẽ lộ tên) -> "ig-react" | "fb-react" | null. cfg.guardReact (thiếu = bật). */
  function reactGuard(host, url, body, cfg) {
    if (cfg && cfg.guardReact === false) return null;
    var site = siteOf(host);
    if (site !== "instagram" && site !== "facebook") return null;
    var b = String(body || "").slice(0, MAX_BODY);
    if (/SeenMutation|UpdateSeenState/.test(b)) return null;
    if (REACT_BODY.test(b) || (site === "instagram" && REACT_URL.test(String(url || "")))) return site === "instagram" ? "ig-react" : "fb-react";
    return null;
  }

  /** JSON nằm cuối 1 khung WebSocket (sau phần đầu nhị phân MQTT / gateway – độ dài không cố định -> dò, không nhảy cóc). */
  function frameJson(text) {
    var t = String(text || "");
    var i = t.indexOf("{\"");
    for (var n = 0; i >= 0 && n < 8; n++) {
      try {
        var o = JSON.parse(t.slice(i));
        if (o && typeof o === "object") return o;
      } catch (e) { /* chưa phải chỗ bắt đầu */ }
      i = t.indexOf("{\"", i + 1);
    }
    return null;
  }

  /** Danh sách tác vụ Lightspeed: { payload: "{epoch_id, tasks:[...]}" } hoặc 1 tác vụ { payload: "{label, payload}" }. */
  function lsTasks(o) {
    var inner = o;
    if (o && typeof o.payload === "string") {
      try { inner = JSON.parse(o.payload); } catch (e) { return null; }
    }
    if (!inner || typeof inner !== "object") return null;
    if (Array.isArray(inner.tasks)) return inner.tasks;
    if (inner.label !== undefined && inner.label !== null) return [inner];
    return null;
  }

  function signalTask(t, site) {
    if (!t || typeof t !== "object") return false;
    var p = typeof t.payload === "string" ? t.payload : JSON.stringify(t.payload || {});
    if (/"last_read_watermark_ts"|"is_typing"\s*:\s*(?:1|true)/.test(p)) return true;
    return site === "facebook" && READ_LABELS.indexOf(String(t.label)) >= 0;
  }

  /**
   * Khung WebSocket có phải "báo đã xem / đang nhập" tin nhắn không -> "drop" (cả khung chỉ toàn tác vụ đó: chặn),
   * "leak" (lẫn với tác vụ khác: KHÔNG chặn để không hỏng Messenger), null.
   */
  function wsVerdict(host, text, cfg) {
    cfg = cfg || {};
    var site = siteOf(host);
    if (!(site === "facebook" && cfg.fbDm === true) && !(site === "instagram" && cfg.igDm === true)) return null;
    var t = String(text || "");
    if (t.indexOf("label") < 0 && t.indexOf("watermark") < 0) return null;
    var tasks = lsTasks(frameJson(t));
    if (!tasks || !tasks.length) return null;
    var hits = tasks.filter(function (x) { return signalTask(x, site); }).length;
    if (!hits) return null;
    return hits === tasks.length ? "drop" : "leak";
  }

  // ------------------------------------------------------------------ gói MQTT của Messenger (edge-chat.facebook.com)
  // Messenger trên facebook.com gửi tác vụ qua gói MQTT PUBLISH chủ đề "/ls_req". Khung lẫn "đã xem" với tác vụ khác
  // (gửi tin, thả cảm xúc…) trước đây phải để lọt; giờ đọc đúng cấu trúc gói -> bỏ riêng tác vụ "đã xem" rồi đóng gói lại.

  /** Tách gói MQTT PUBLISH: { head, topic (chuỗi), id (2 byte nếu QoS > 0), payload }. Sai độ dài / không phải PUBLISH -> null. */
  function mqttParse(u8) {
    if (!u8 || u8.length < 5 || (u8[0] >> 4) !== 3) return null;
    var len = 0;
    var mul = 1;
    var i = 1;
    var b;
    do {
      if (i >= u8.length || i > 4) return null;
      b = u8[i++];
      len += (b & 127) * mul;
      mul *= 128;
    } while (b & 128);
    if (i + len !== u8.length || i + 2 > u8.length) return null; // độ dài khai báo phải khớp đúng cả khung
    var tlen = (u8[i] << 8) | u8[i + 1];
    var p = i + 2 + tlen;
    var idEnd = p + (((u8[0] >> 1) & 3) ? 2 : 0);
    if (idEnd > u8.length) return null;
    var topic = "";
    try { topic = new TextDecoder("utf-8", { fatal: true }).decode(u8.subarray(i + 2, p)); } catch (e) { return null; }
    return { head: u8[0], topic: topic, id: u8.subarray(p, idEnd), payload: u8.subarray(idEnd) };
  }

  /** Đóng gói lại PUBLISH với payload mới (giữ nguyên cờ, chủ đề, mã gói). */
  function mqttBuild(pk, payload) {
    var topic = new TextEncoder().encode(pk.topic);
    var rest = 2 + topic.length + pk.id.length + payload.length;
    var lenBytes = [];
    var x = rest;
    do {
      var d = x % 128;
      x = Math.floor(x / 128);
      lenBytes.push(x > 0 ? d | 128 : d);
    } while (x > 0);
    var out = new Uint8Array(1 + lenBytes.length + rest);
    var o = 0;
    out[o++] = pk.head;
    lenBytes.forEach(function (v) { out[o++] = v; });
    out[o++] = (topic.length >> 8) & 255;
    out[o++] = topic.length & 255;
    out.set(topic, o);
    o += topic.length;
    out.set(pk.id, o);
    o += pk.id.length;
    out.set(payload, o);
    return out;
  }

  /**
   * Khung MQTT "/ls_req" có tác vụ "đã xem" (Facebook / Messenger, đang bật fbDm):
   *  - tác vụ 21 (đánh dấu đã đọc) -> đổi sang cuộc trò chuyện của CHÍNH BẠN (selfId): máy chủ vẫn nhận 1 tác vụ hợp lệ,
   *    trang không phải gửi lại, người kia không thấy "đã xem";
   *  - tác vụ 72 / 235 / watermark khác -> bỏ khỏi danh sách; tác vụ khác (gửi tin…) giữ nguyên.
   * Trả Uint8Array (khung mới) | "drop" (không còn gì để gửi) | null (không phải / không đọc được -> giữ cách cũ).
   */
  function wsRewrite(host, u8, cfg, selfId) {
    if (siteOf(host) !== "facebook" || !cfg || cfg.fbDm !== true) return null;
    var pk = mqttParse(u8);
    if (!pk || pk.topic !== "/ls_req") return null;
    var outer;
    var inner;
    try {
      outer = JSON.parse(new TextDecoder().decode(pk.payload));
      inner = outer && typeof outer.payload === "string" ? JSON.parse(outer.payload) : null;
    } catch (e) { return null; }
    if (!inner || !Array.isArray(inner.tasks)) return null; // 1 tác vụ (đang nhập) -> wsVerdict xử lý như cũ
    var self = /^\d{5,20}$/.test(String(selfId || "")) ? String(selfId) : "";
    var changed = false;
    var keep = [];
    inner.tasks.forEach(function (t) {
      if (!signalTask(t, "facebook")) {
        keep.push(t);
        return;
      }
      changed = true;
      if (String(t.label) !== "21" || !self) return;
      var p = {};
      try { p = typeof t.payload === "string" ? JSON.parse(t.payload) : t.payload || {}; } catch (e) { p = {}; }
      var q = { thread_id: self, last_read_watermark_ts: p.last_read_watermark_ts };
      if (p.sync_group !== undefined) q.sync_group = p.sync_group;
      var copy = {};
      Object.keys(t).forEach(function (k) { copy[k] = t[k]; });
      copy.payload = JSON.stringify(q);
      if (copy.queue_name !== undefined) copy.queue_name = self;
      keep.push(copy);
    });
    if (!changed) return null;
    if (!keep.length) return "drop";
    inner.tasks = keep;
    outer.payload = JSON.stringify(inner);
    return mqttBuild(pk, new TextEncoder().encode(JSON.stringify(outer)));
  }

  // ------------------------------------------------------------------ News Feed Facebook: ẩn quảng cáo / "Gợi ý cho bạn"

  /**
   * 1 mục News Feed (props.edge của CometNewsFeedUnit) có nên ẩn không -> "ad" | "suggest" | null.
   * Quảng cáo: edge.category = "SPONSORED" hoặc node.sponsored_data. Gợi ý: min_gap_type_index_string = MinGapType.IFR.
   */
  function feedHide(edge, cfg, ifr) {
    if (!edge || typeof edge !== "object" || !cfg) return null;
    var node = edge.node && typeof edge.node === "object" ? edge.node : {};
    if (cfg.fbNoAds === true && (edge.category === "SPONSORED" || !!node.sponsored_data)) return "ad";
    if (cfg.fbNoSuggest === true && ifr !== null && ifr !== undefined && edge.min_gap_type_index_string !== undefined &&
      edge.min_gap_type_index_string !== null && Number(edge.min_gap_type_index_string) === Number(ifr)) return "suggest";
    return null;
  }

  /** Mã tài khoản Facebook đang đăng nhập (cookie c_user) hoặc "". */
  function selfIdFrom(cookie) {
    var m = /(?:^|;\s*)c_user=(\d{5,20})(?:;|$)/.exec(String(cookie || ""));
    return m ? m[1] : "";
  }

  // ------------------------------------------------------------------ link sạch (bỏ mã theo dõi)

  var PLATFORM = /(?:^|\.)(?:facebook\.com|fb\.watch|fb\.me|messenger\.com|instagram\.com|tiktok\.com)$/i;
  var TRACK_ANY = /^(?:fbclid|igsh|igshid|mibextid|utm_[a-z_]+)$/i;
  var TRACK_PLATFORM = /^(?:__cft__.*|__tn__|__xts__.*|_t|_r|is_from_webapp|sender_device|sender_web_id|share_app_id|share_link_id|share_item_id|share_source|share_url|u_code|tt_from|checksum|sec_user_id|social_share_type|timestamp|web_id|user_id|si|ref|refsrc|hrc|_rdr|eav|paipv|rdid|comment_tracking|acontext|sfnsn)$/i;

  /** Link sạch: mở thẳng đích của l.facebook.com/l.php?u=, l.instagram.com/?u=; bỏ mã theo dõi. Sai / không đổi -> nguyên. */
  function cleanUrl(raw, depth) {
    var s = String(raw || "");
    var u;
    try { u = new URL(s); } catch (e) { return s; }
    if (!/^https?:$/.test(u.protocol)) return s;
    var h = u.hostname.toLowerCase();
    if ((/^(?:l|lm)\.(?:facebook|messenger)\.com$/.test(h) && u.pathname === "/l.php") || h === "l.instagram.com") {
      var target = u.searchParams.get("u");
      if (target && /^https?:\/\//i.test(target) && (depth || 0) < 2) return cleanUrl(target, (depth || 0) + 1);
      return s;
    }
    var platform = PLATFORM.test(h);
    var keys = [];
    u.searchParams.forEach(function (_v, k) { if (keys.indexOf(k) < 0) keys.push(k); });
    var drop = keys.filter(function (k) { return TRACK_ANY.test(k) || (platform && TRACK_PLATFORM.test(k)); });
    if (!drop.length) return s;
    drop.forEach(function (k) { u.searchParams.delete(k); });
    return u.toString().replace(/\?(?=#|$)/, "");
  }

  /** Đoạn chữ chỉ gồm 1 link mạng xã hội -> link sạch; còn lại giữ nguyên (không đụng chữ bạn tự sao chép). */
  function cleanCopied(text) {
    var t = String(text || "");
    var trimmed = t.trim();
    if (!/^https?:\/\/\S+$/i.test(trimmed) || trimmed.length > 2000) return t;
    var host = "";
    try { host = new URL(trimmed).hostname; } catch (e) { return t; }
    return PLATFORM.test(host) || /^l\.instagram\.com$/i.test(host) ? cleanUrl(trimmed) : t;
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

  var api = {
    match: match, bodyText: bodyText, siteOf: siteOf, tiktokPath: tiktokPath, fakeBody: fakeBody, wantItems: wantItems,
    reactGuard: reactGuard, frameJson: frameJson, lsTasks: lsTasks, wsVerdict: wsVerdict, cleanUrl: cleanUrl, cleanCopied: cleanCopied,
    mqttParse: mqttParse, mqttBuild: mqttBuild, wsRewrite: wsRewrite, feedHide: feedHide, selfIdFrom: selfIdFrom,
  };
  if (typeof module === "object" && module && module.exports) {
    module.exports = api; // kiểm thử (Node) – không cài hook
    return;
  }
  if (typeof window === "undefined" || window.__tdAnDanhOn) return;
  Object.defineProperty(window, "__tdAnDanhOn", { value: true });

  // ------------------------------------------------------------------ cài hook trong trang
  // Mặc định BẬT ngay từ đầu (document_start) – cấu hình thật từ popup tới ngay sau qua sự kiện.
  var cfg = {
    igStory: true, fbStory: true, ttStory: true, ttStats: true, ttBgPlay: false, ttAudio: false,
    igDm: false, fbDm: false, guardReact: true, cleanLinks: true,
    fbReceiptsOff: false, fbNoAds: false, fbNoSuggest: false, fbNoRefresh: false,
  };
  var host = location.hostname;
  var FAKE = fakeBody(siteOf(host));

  document.addEventListener("tdandanh:config", function (e) {
    try {
      var c = JSON.parse(String(e.detail || "{}"));
      cfg = {
        igStory: c.igStory !== false, fbStory: c.fbStory !== false, ttStory: c.ttStory !== false, ttStats: c.ttStats !== false,
        ttBgPlay: c.ttBgPlay === true, ttAudio: c.ttAudio === true,
        igDm: c.igDm === true, fbDm: c.fbDm === true, guardReact: c.guardReact !== false, cleanLinks: c.cleanLinks !== false,
        fbReceiptsOff: c.fbReceiptsOff === true, fbNoAds: c.fbNoAds === true, fbNoSuggest: c.fbNoSuggest === true,
        fbNoRefresh: c.fbNoRefresh === true,
      };
      fbTools();
    } catch (err) { /* bỏ qua */ }
  });

  function blocked(rule) {
    document.dispatchEvent(new CustomEvent("tdandanh:blocked", { detail: rule }));
  }

  // Hỏi lại trước khi thả cảm xúc / trả lời story. Đồng ý 1 lần -> 30 giây sau không hỏi nữa (1 thao tác gửi vài yêu cầu).
  var allowUntil = 0;
  function confirmReact(url, body) {
    if (!reactGuard(host, url, body, cfg) || Date.now() < allowUntil) return true;
    var ok = true;
    try {
      ok = window.confirm("Diejj134: thả cảm xúc / trả lời story sẽ cho người đăng THẤY TÊN bạn (kể cả khi đang xem ẩn danh).\n\nVẫn gửi?");
    } catch (e) { ok = true; }
    if (ok) allowUntil = Date.now() + 30000;
    else document.dispatchEvent(new CustomEvent("tdandanh:blocked", { detail: "react-cancel" }));
    return ok;
  }

  // Gửi nguyên văn phản hồi có danh sách video sang tiktok.js (chuỗi – sự kiện giữa 2 "thế giới" chỉ chở được chuỗi)
  function shareItems(text) {
    if (typeof text === "string" && text.length > 20 && text.length < 4e6) {
      document.dispatchEvent(new CustomEvent("tdandanh:items", { detail: text }));
    }
  }

  var isTikTok = siteOf(host) === "tiktok";
  // facebook.com (không phải Messenger riêng): News Feed
  var isFbFeed = /(?:^|\.)facebook\.com$/i.test(host) && siteOf(host) === "facebook";

  // "Trang luôn đang hiện": TikTok – phát nền (chuyển tab vẫn phát); Facebook – không tự tải lại News Feed khi quay lại tab.
  // Chỉ khi bạn bật; chỉ chặn sự kiện của CẢ TRANG (không đụng focus / blur của ô nhập liệu).
  var shieldOn = isTikTok ? function () { return cfg.ttBgPlay; } : isFbFeed ? function () { return cfg.fbNoRefresh; } : null;
  if (shieldOn && typeof Document !== "undefined" && typeof window.addEventListener === "function") {
    var realHidden = Object.getOwnPropertyDescriptor(Document.prototype, "hidden");
    var realState = Object.getOwnPropertyDescriptor(Document.prototype, "visibilityState");
    if (realHidden && realState && realHidden.get && realState.get) try {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        get: function () { return shieldOn() ? false : realHidden.get.call(document); },
      });
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: function () { return shieldOn() ? "visible" : realState.get.call(document); },
      });
    } catch (e) { /* trình duyệt không cho -> bỏ qua */ }
    var stopHide = function (e) {
      if (shieldOn() && e.isTrusted && (e.target === document || e.target === window)) e.stopImmediatePropagation();
    };
    var pageEvents = isTikTok ? ["visibilitychange", "blur", "pagehide"]
      : ["visibilitychange", "blur", "focus", "pagehide", "pageshow", "freeze", "resume"];
    pageEvents.forEach(function (ev) {
      window.addEventListener(ev, stopHide, true);
      if (ev === "visibilitychange" || ev === "freeze" || ev === "resume") document.addEventListener(ev, stopHide, true);
    });
    if (isFbFeed && typeof document.hasFocus === "function") {
      var realFocus = document.hasFocus;
      try {
        Object.defineProperty(document, "hasFocus", {
          configurable: true, writable: true,
          value: function () { return shieldOn() ? true : realFocus.call(document); },
        });
      } catch (e) { /* bỏ qua */ }
    }
  }

  if (isTikTok && typeof Document !== "undefined" && typeof window.addEventListener === "function") {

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
      var body = Promise.resolve("");
      try {
        if (init && init.body !== undefined && init.body !== null) body = Promise.resolve(bodyText(init.body));
        else if (isReq && !/^(?:GET|HEAD)$/i.test(String(method)) && !input.bodyUsed) {
          body = input.clone().text().catch(function () { return ""; });
        }
      } catch (e) { body = Promise.resolve(""); } // than đã đọc / luồng không sao chép được -> coi như rỗng, KHÔNG làm hỏng fetch
      return body.then(function (text) {
        var rule = match(host, url, text, cfg, method);
        if (!rule && !confirmReact(url, text)) rule = "react-cancel";
        if (rule === "react-cancel") return new Response(FAKE, { status: 200, headers: { "content-type": "application/json" } });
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
    // Yêu cầu bị chặn: không gửi đi nhưng vẫn "xong" như thật (200 + JSON thành công giả) – nếu để treo, trang chờ mãi,
    // giữ hàng đợi yêu cầu hoặc gửi lại liên tục.
    var fakeXhr = function (xhr) {
      var json = null;
      try { json = JSON.parse(FAKE); } catch (e) { /* bỏ qua */ }
      var type = "";
      try { type = xhr.responseType || ""; } catch (e) { /* bỏ qua */ }
      var props = {
        readyState: 4, status: 200, statusText: "OK", responseURL: "",
        responseText: FAKE, response: type === "json" ? json : type === "" || type === "text" ? FAKE : null,
      };
      Object.keys(props).forEach(function (k) {
        try { Object.defineProperty(xhr, k, { configurable: true, get: function () { return props[k]; } }); } catch (e) { /* bỏ qua */ }
      });
      setTimeout(function () {
        ["readystatechange", "load", "loadend"].forEach(function (t) {
          try {
            var ev = t !== "readystatechange" && typeof ProgressEvent === "function" ? new ProgressEvent(t) : new Event(t);
            xhr.dispatchEvent(ev);
          } catch (e) { /* bỏ qua */ }
        });
      }, 0);
    };
    XHR.send = function (body) {
      var r = reqs.get(this) || {};
      var text = bodyText(body);
      var rule = match(host, r.url, text, cfg, r.method);
      if (!rule && !confirmReact(r.url, text)) {
        fakeXhr(this); // bạn chọn không gửi
        return undefined;
      }
      if (rule) {
        blocked(rule);
        fakeXhr(this); // không gửi đi
        return undefined;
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

  // WebSocket (tin nhắn Messenger / Instagram – Beta): chỉ chặn khung CHỈ chứa "đã xem" / "đang nhập"
  var WS = window.WebSocket && window.WebSocket.prototype;
  if (WS && typeof WS.send === "function" && siteOf(host) !== "tiktok") {
    var origWsSend = WS.send;
    var decoder = typeof TextDecoder !== "undefined" ? new TextDecoder("utf-8") : null;
    WS.send = function (data) {
      try {
        if (cfg.fbDm || cfg.igDm) {
          var text = typeof data === "string" ? data
            : decoder && (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) && data.byteLength < 65536 ? decoder.decode(data) : "";
          var v = text ? wsVerdict(host, text, cfg) : null;
          if (v && typeof data !== "string") {
            // gói MQTT đọc được: bỏ / đổi riêng tác vụ "đã xem" (cả khi lẫn với tin nhắn gửi đi)
            var u8 = data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
            var fixed = wsRewrite(host, u8, cfg, selfIdFrom(document.cookie));
            if (fixed === "drop") v = "drop";
            else if (fixed) {
              blocked("fb-msg");
              return origWsSend.call(this, data instanceof ArrayBuffer ? fixed.buffer : fixed);
            }
          }
          if (v === "drop") {
            blocked(siteOf(host) === "instagram" ? "ig-msg" : "fb-msg");
            return undefined;
          }
        }
      } catch (e) { /* lỗi đọc khung -> gửi bình thường */ }
      return origWsSend.apply(this, arguments);
    };
  }

  // ------------------------------------------------------------------ tiện ích Facebook (chỉ khi bạn bật trong popup)
  // Dùng mô-đun nội bộ của chính trang Facebook (window.require / requireLazy) – có sẵn sau khi trang nạp xong, nên thử lại
  // vài lần. Lỗi / Facebook đổi mã -> lặng lẽ bỏ qua, trang vẫn chạy bình thường.
  var feedPatched = false;
  var receiptsTried = false;
  var fbTimer = 0;
  var fbTicks = 0;

  // Ẩn quảng cáo / "Gợi ý cho bạn": bọc thành phần CometNewsFeedUnit – mục bị ẩn hiển thị rỗng (không tải, không đếm).
  function patchFeed() {
    if (feedPatched || typeof window.requireLazy !== "function") return;
    feedPatched = true;
    try {
      window.requireLazy(["CometNewsFeedUnit.react", "react", "MinGapType"], function (unit, react, gap) {
        try {
          var mod = unit && typeof unit.type !== "function" && unit.default ? unit.default : unit;
          var R = react && typeof react.createElement === "function" ? react : react && react.default;
          if (!mod || typeof mod.type !== "function" || mod.type.__tdFeed || !R) return;
          var ifr = gap ? (gap.IFR !== undefined ? gap.IFR : gap.default && gap.default.IFR) : null;
          var inner = mod.type;
          var outer = function (props) {
            var hide = null;
            try { hide = feedHide(props && props.edge, cfg, ifr); } catch (e) { hide = null; }
            return hide ? null : R.createElement(inner, props);
          };
          outer.__tdFeed = true;
          mod.type = outer;
        } catch (e) { /* Facebook đổi cấu trúc -> bỏ qua */ }
      });
    } catch (e) { /* bỏ qua */ }
  }

  // Tắt "Đã xem" GỐC của Messenger (cài đặt quyền riêng tư của chính tài khoản – có tác dụng cả với chat mã hoá đầu cuối).
  // Giống bạn tự vào Messenger > Quyền riêng tư > Thông báo đã đọc > Tắt. Chỉ GHI khi đang bật; Messenger tự đồng bộ.
  function receiptsOff() {
    if (receiptsTried || typeof window.require !== "function") return;
    var boot;
    try { boot = window.require("Bootloader"); } catch (e) { return; }
    if (!boot || typeof boot.loadModules !== "function") return;
    receiptsTried = true;
    var names = ["LSOptimisticallyUpdateMessagingPrivacySettingsStoredProcedure", "LSFactory", "LSDatabaseSingleton", "LSIntEnum", "LSReadReceiptSettingState"];
    var pick = function (n) {
      var m = window.require(n);
      return m && m.default !== undefined ? m.default : m;
    };
    try {
      boot.loadModules(names, function () {
        try {
          var update = pick(names[0]);
          var factory = pick(names[1]);
          var single = window.require(names[2]);
          var intEnum = window.require(names[3]);
          var state = pick(names[4]);
          var off = state && state.DISABLED;
          if (typeof update !== "function" || typeof factory !== "function" || off === undefined || !single) return;
          Promise.resolve(single.LSDatabaseSingleton || single).then(function (db) {
            if (!db || typeof db.runInTransaction !== "function") return null;
            return db.runInTransaction(function (tx) {
              return tx.messaging_privacy_settings.entries().next().then(function (r) {
                var v = r && !r.done && r.value && r.value[1] ? r.value[1].readReceiptsDisabled : undefined;
                return Array.isArray(v) ? Number(v[1]) : v === undefined || v === null ? undefined : Number(v);
              });
            }, "readonly").then(function (now) {
              if (now === undefined || now === Number(off)) return null; // chưa có cài đặt / đã tắt rồi -> không ghi
              return db.runInTransaction(function (tx) {
                return update(factory(tx), { readReceiptsDisabled: intEnum && intEnum.ofNumber ? intEnum.ofNumber(Number(off)) : off });
              }, "readwrite");
            });
          }).catch(function () { /* bỏ qua */ });
        } catch (e) { /* bỏ qua */ }
      }, "tdandanh");
    } catch (e) { /* bỏ qua */ }
  }

  function fbTools() {
    if (siteOf(host) !== "facebook") return;
    var want = function () {
      return ((cfg.fbNoAds || cfg.fbNoSuggest) && isFbFeed && !feedPatched) || (cfg.fbReceiptsOff && !receiptsTried);
    };
    var run = function () {
      if ((cfg.fbNoAds || cfg.fbNoSuggest) && isFbFeed) patchFeed();
      if (cfg.fbReceiptsOff) receiptsOff();
    };
    run();
    if (!want() || fbTimer) return;
    fbTicks = 0;
    fbTimer = setInterval(function () {
      run();
      if (!want() || ++fbTicks > 60) {
        clearInterval(fbTimer);
        fbTimer = 0;
      }
    }, 1000);
  }

  // Link sạch: bấm link -> bỏ mã theo dõi / mở thẳng link ngoài; sao chép link -> bản sạch
  if (typeof window.addEventListener === "function") {
    var fixLink = function (e) {
      if (!cfg.cleanLinks) return;
      var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
      if (!a) return;
      var clean = cleanUrl(a.href);
      if (clean !== a.href) a.setAttribute("href", clean);
    };
    ["mousedown", "click", "auxclick", "contextmenu", "focusin"].forEach(function (ev) { window.addEventListener(ev, fixLink, true); });
    document.addEventListener("copy", function (e) {
      if (!cfg.cleanLinks || !e.clipboardData || !window.getSelection) return;
      var sel = String(window.getSelection() || "");
      var clean = cleanCopied(sel);
      if (clean !== sel) {
        e.clipboardData.setData("text/plain", clean);
        e.preventDefault();
      }
    }, true);
  }
  var clip = navigator.clipboard;
  if (clip && typeof clip.writeText === "function") {
    var origWrite = clip.writeText.bind(clip);
    try {
      clip.writeText = function (text) { return origWrite(cfg.cleanLinks ? cleanCopied(text) : text); };
    } catch (e) { /* bỏ qua */ }
  }

  document.dispatchEvent(new CustomEvent("tdandanh:ready"));
})();
