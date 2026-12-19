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

  // Instagram: GraphQL PolarisStoriesV3SeenMutation / PolarisAPIReelSeenMutation (biến viewSeenAt) hoặc REST
  // /api/v1/stories/reel/seen, /api/v1/media/seen. Tên truy vấn GraphQL nằm trong thân (fb_api_req_friendly_name) HOẶC
  // chỉ trong header X-FB-Friendly-Name (đối chiếu 12/2026) -> so khớp cả hai.
  var IG_BODY = /(?:Stor(?:y|ies)|Reel)[A-Za-z0-9_]*Seen[A-Za-z0-9_]*Mutation|viewSeenAt|view_seen_at|reelMediaSeen/;
  var IG_URL = /\/api\/v1\/(?:stories\/reel|media)\/seen(?:[/?#]|$)/;
  // Facebook: GraphQL storiesUpdateSeenStateMutation (+ biến thể Stor(y|ies)...Seen...Mutation)
  var FB_BODY = /stor(?:y|ies)(?:Update)?SeenState/i;
  // TikTok (chỉ yêu cầu POST): báo đã xem story (story/view, story/sec) – và tuỳ chọn: thống kê lượt xem video
  var TT_STORY = /\/(?:tiktok\/(?:v1\/)?story\/view|api\/(?:[^/?#]+\/)?story\/(?:view|sec))(?:[/?#]|$)/i;
  var TT_STATS = /\/(?:aweme\/v1\/aweme\/stats|api\/item\/stats)(?:[/?#]|$)/i;

  // Tin nhắn (Beta). Facebook / Messenger: tác vụ Lightspeed 21 (mang last_read_watermark_ts), 72, 235 chỉ gửi khi mở
  // cuộc trò chuyện CHƯA đọc (đo thực tế 09/2026). Instagram: chưa có số đo -> chỉ nhận theo trường last_read_watermark_ts.
  var READ_LABELS = ["21", "72", "235"];
  var DM_URL = /\/api\/v1\/direct_v2\/threads\/[^/?#]+\/items\/[^/?#]+\/seen(?:[/?#]|$)|\/ajax\/mercury\/(?:change_read_status|mark_seen)\.php/;
  // Instagram 2026: useIGDMarkThreadAsReadMutation + useIGDMarkThreadAsReadValidationMutation (tên chỉ có ở header).
  var DM_BODY = /Mark[A-Za-z0-9]*(?:Read|Seen)[A-Za-z0-9]*Mutation|MarkThreadAsRead|markThreadRead|IGDMarkThread|[A-Za-z0-9]*Typing(?:Indicator)?[A-Za-z0-9]*Mutation/;
  var IG_TYPING = /\\?"(?:indicate_activity|typing_activity)\\?"/;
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
   * cfg: { igStory, fbStory, ttStory, ttStats } (thiếu = bật). fname: tên truy vấn GraphQL lấy từ header (nếu có).
   */
  function match(host, url, body, cfg, method, fname) {
    cfg = cfg || {};
    var site = siteOf(host);
    var u = String(url || "");
    var b = String(body || "").slice(0, MAX_BODY) + (fname ? "\n" + String(fname).slice(0, 200) : "");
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

  /** Giá trị 1 header (Headers, mảng [[tên, giá trị]] hoặc object thường), không phân biệt hoa thường. */
  function headerGet(headers, name) {
    try {
      if (!headers) return "";
      if (typeof headers.get === "function") return String(headers.get(name) || "");
      if (Array.isArray(headers)) {
        for (var i = 0; i < headers.length; i++) {
          if (headers[i] && String(headers[i][0]).toLowerCase() === name) return String(headers[i][1] || "");
        }
        return "";
      }
      if (typeof headers === "object") {
        for (var k in headers) {
          if (Object.prototype.hasOwnProperty.call(headers, k) && k.toLowerCase() === name) return String(headers[k] || "");
        }
      }
    } catch (e) { /* bỏ qua */ }
    return "";
  }

  /** Tên truy vấn GraphQL của Meta: header X-FB-Friendly-Name, không có thì fb_api_req_friendly_name trong thân. */
  function friendlyName(headers, body) {
    var h = headerGet(headers, "x-fb-friendly-name");
    if (h) return h.slice(0, 200);
    var m = /(?:^|&)fb_api_req_friendly_name=([^&]{1,200})/.exec(String(body || "").slice(0, MAX_BODY));
    if (!m) return "";
    try { return decodeURIComponent(m[1].replace(/\+/g, " ")); } catch (e) { return m[1]; }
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
  function reactGuard(host, url, body, cfg, fname) {
    if (cfg && cfg.guardReact === false) return null;
    var site = siteOf(host);
    if (site !== "instagram" && site !== "facebook") return null;
    var b = String(body || "").slice(0, MAX_BODY) + (fname ? "\n" + String(fname).slice(0, 200) : "");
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
    // Instagram: khung "đang nhập" (indicate_activity / typing_activity) – không bao giờ chặn khung có nội dung tin nhắn
    if (site === "instagram" && t.length < 16384 && IG_TYPING.test(t) && !/\\?"text\\?"\s*:/.test(t)) return "drop";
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

  // ------------------------------------------------------------------ Messenger 2026: wss://gateway.facebook.com/ws/lightspeed
  // Từ cuối 2026 Messenger trên facebook.com không còn dùng gói MQTT mà dùng "khung gateway" (nhiều khung / 1 lần gửi):
  //   0x0f mở luồng · 0x0d dữ liệu · 0x0c xác nhận: [loại, luồng 2 byte, độ dài 3 byte, thân] (số little-endian)
  //   0x09 / 0x0a ping / pong (1 byte) · 0x0e đóng luồng (3 byte)
  // Thân khung dữ liệu = 2 byte số thứ tự + JSON {app_id, payload (chuỗi JSON), request_id, type}. type 3 = danh sách tác vụ
  // {epoch_id, tasks:[{label, payload, queue_name, task_id}]}, type 4 = 1 tác vụ. Nhãn 21 = đánh dấu ĐÃ ĐỌC (cả chat mã hoá
  // đầu cuối, sync_group 95), nhãn 3 = đang nhập (is_typing). Nguồn: mã mở mautrix-meta + HushFacebookWeb (đo thực tế 11/2026).
  // Cách làm: bỏ RIÊNG tác vụ 21 khỏi yêu cầu (phần còn lại – gửi tin, thả cảm xúc – đi nguyên vẹn), đổi is_typing 1 -> 0;
  // KHÔNG BAO GIỜ bỏ cả khung (máy chủ sẽ chờ mãi luồng đó). Tác vụ bị bỏ không có ai trả lời -> trang gửi lại mãi và
  // giữ hàng đợi của cuộc trò chuyện (cả tin bạn gửi) -> khi máy chủ xác nhận luồng, tự báo cho trang "tác vụ đã xong".
  var GW_SHORT = { 9: 1, 10: 1, 14: 3 };
  var GW_DATA = 13;
  var GW_ACK = 12;

  /** Tách 1 lần gửi thành các khung gateway; không đúng định dạng (vd gói MQTT) -> null. */
  function gwFrames(u8) {
    if (!u8 || !u8.length) return null;
    var frames = [];
    var at = 0;
    while (at < u8.length) {
      var type = u8[at];
      var short = GW_SHORT[type];
      if (short) {
        if (at + short > u8.length) return null;
        frames.push({ type: type, raw: u8.subarray(at, at + short) });
        at += short;
        continue;
      }
      if ((type !== 12 && type !== 13 && type !== 15) || at + 6 > u8.length) return null;
      var len = u8[at + 3] | (u8[at + 4] << 8) | (u8[at + 5] << 16);
      if (at + 6 + len > u8.length) return null;
      frames.push({ type: type, stream: u8[at + 1] | (u8[at + 2] << 8), body: u8.subarray(at + 6, at + 6 + len) });
      at += 6 + len;
    }
    return frames;
  }

  function gwWrite(frames) {
    var size = 0;
    frames.forEach(function (f) { size += f.raw ? f.raw.length : 6 + f.body.length; });
    var out = new Uint8Array(size);
    var at = 0;
    frames.forEach(function (f) {
      if (f.raw) {
        out.set(f.raw, at);
        at += f.raw.length;
        return;
      }
      var n = f.body.length;
      out[at] = f.type;
      out[at + 1] = f.stream & 255;
      out[at + 2] = (f.stream >> 8) & 255;
      out[at + 3] = n & 255;
      out[at + 4] = (n >> 8) & 255;
      out[at + 5] = (n >> 16) & 255;
      out.set(f.body, at + 6);
      at += 6 + n;
    });
    return out;
  }

  // Số nguyên > 2^53 (epoch_id, request_id 19 chữ số) – JSON.parse làm tròn sai -> đọc thành chuỗi đánh dấu rồi ghi lại đúng chữ số.
  var BIG = "\u0000n:";
  var BIG_BACK = /"\\u0000n:(-?\d+)"/g;

  function protectBig(text) {
    var out = "";
    var last = 0;
    var at = 0;
    while (at < text.length) {
      var ch = text.charAt(at);
      if (ch === "\"") {
        at++;
        while (at < text.length && text.charAt(at) !== "\"") at += text.charAt(at) === "\\" ? 2 : 1;
        at++;
        continue;
      }
      if (ch === "-" || (ch >= "0" && ch <= "9")) {
        var end = at + 1;
        while (end < text.length && "0123456789.eE+-".indexOf(text.charAt(end)) >= 0) end++;
        var tok = text.slice(at, end);
        if (/^-?\d{16,}$/.test(tok) && !Number.isSafeInteger(Number(tok))) {
          out += text.slice(last, at) + JSON.stringify(BIG + tok);
          last = end;
        }
        at = end;
        continue;
      }
      at++;
    }
    return out + text.slice(last);
  }

  function writeJson(v) { return JSON.stringify(v).replace(BIG_BACK, "$1"); }

  /** JSON -> đối tượng, CHỈ khi ghi lại cho ra đúng chuỗi cũ (không bao giờ đổi gì ngoài phần cố ý sửa). */
  function readJson(text) {
    try {
      var v = JSON.parse(protectBig(String(text)));
      return writeJson(v) === String(text) ? v : null;
    } catch (e) { return null; }
  }

  function taskIdText(id) {
    var t = typeof id === "number" ? String(id) : typeof id === "string" ? id.replace(BIG, "") : "";
    return /^\d{1,20}$/.test(t) ? t : null;
  }

  /** Tác vụ "đang nhập" (nhãn 3, is_typing 1) -> đổi thành is_typing 0 (yêu cầu vẫn đi, không ai phải chờ). */
  function quietTyping(t) {
    if (!t || String(t.label) !== "3" || typeof t.payload !== "string") return false;
    var p = readJson(t.payload);
    if (!p || (p.is_typing !== 1 && p.is_typing !== true)) return false;
    p.is_typing = p.is_typing === true ? false : 0;
    t.payload = writeJson(p);
    return true;
  }

  /**
   * Sửa 1 lần gửi trên socket gateway (Facebook / Messenger khi bật fbDm, Instagram khi bật igDm).
   * Trả { bytes, answers: [{ stream, requestId, tasks }] } nếu có sửa; null nếu không phải gateway / không có gì để sửa.
   */
  function gwRewrite(host, u8, cfg) {
    var site = siteOf(host);
    if (!cfg || !((site === "facebook" && cfg.fbDm === true) || (site === "instagram" && cfg.igDm === true))) return null;
    var frames = gwFrames(u8);
    if (!frames) return null;
    var dec = new TextDecoder();
    var enc = new TextEncoder();
    var changed = false;
    var answers = [];
    var out = frames.map(function (f) {
      if (f.type !== GW_DATA || !f.body || f.body.length < 3 || f.body[2] !== 0x7b) return f;
      var outer = readJson(dec.decode(f.body.subarray(2)));
      if (!outer || typeof outer !== "object" || typeof outer.payload !== "string") return f;
      var inner = readJson(outer.payload);
      if (!inner || typeof inner !== "object") return f;
      var edited = false;
      var done = [];
      if (outer.type === 3 && Array.isArray(inner.tasks)) {
        var keep = [];
        inner.tasks.forEach(function (t) {
          if (t && String(t.label) === "21") {
            var id = taskIdText(t.task_id);
            if (id) done.push(id);
            edited = true;
            return;
          }
          if (quietTyping(t)) edited = true;
          keep.push(t);
        });
        inner.tasks = keep;
      } else if (outer.type === 4 && quietTyping(inner)) {
        edited = true;
      }
      if (!edited) return f;
      changed = true;
      if (done.length) answers.push({ stream: f.stream, requestId: outer.request_id, tasks: done });
      outer.payload = writeJson(inner);
      var json = enc.encode(writeJson(outer));
      var body = new Uint8Array(2 + json.length);
      body.set(f.body.subarray(0, 2));
      body.set(json, 2);
      return { type: f.type, stream: f.stream, body: body };
    });
    return changed ? { bytes: gwWrite(out), answers: answers } : null;
  }

  /** Khung "tác vụ đã xong" (đúng câu chữ máy chủ dùng: taskExists + removeTask) gửi riêng cho trang, không lên máy chủ. */
  function gwDoneFrame(ans) {
    var steps = ans.tasks.map(function (id) {
      return "[4,0,1,[5,\"taskExists\",[19,\"" + id + "\"]]],[23,[2,0],[1,[5,\"removeTask\",[19,\"" + id + "\"],[9]]]]";
    });
    var step = steps.length === 1 ? steps[0] : steps.map(function (x) { return "[1," + x + "]"; }).join(",");
    var text = writeJson({ request_id: ans.requestId, payload: "{\"name\":null,\"step\":[1," + step + "]}", sp: ["taskExists", "removeTask"], target: 3 });
    var json = new TextEncoder().encode(text);
    var body = new Uint8Array(2 + json.length);
    body.set(json, 2);
    return gwWrite([{ type: GW_DATA, stream: ans.stream, body: body }]);
  }

  // ------------------------------------------------------------------ tin nhắn: "giả như đang ở tab khác"
  // Messenger / Instagram chỉ đánh dấu ĐÃ ĐỌC khi tab đang hiện + đang được chọn. Ở trang tin nhắn (bật tin nhắn + mục này),
  // tiện ích báo cho trang là tab đang ẩn, không được chọn -> trang không gửi "đã xem" ngay từ gốc, kể cả chat mã hoá đầu cuối
  // (phần tiện ích không đọc được gói). Chỉ ở trang tin nhắn: story / video ở chỗ khác vẫn phát bình thường.

  /** Đang ở trang tin nhắn? (messenger.com; facebook.com/messages, /t/; instagram.com/direct) */
  function chatRoute(host, path) {
    var site = siteOf(host);
    var p = String(path || "");
    if (site === "facebook") return /(?:^|\.)messenger\.com$/i.test(String(host || "")) || /^\/(?:messages|t)(?:\/|$)/.test(p);
    if (site === "instagram") return /^\/direct(?:\/|$)/.test(p);
    return false;
  }

  /** Trạng thái tab báo cho trang: "hidden" (che trang tin nhắn) | "visible" (phát nền / không tự tải lại) | null (thật). */
  function pageMode(host, path, cfg) {
    var site = siteOf(host);
    cfg = cfg || {};
    if (cfg.dmShield !== false && chatRoute(host, path) &&
      ((site === "facebook" && cfg.fbDm === true) || (site === "instagram" && cfg.igDm === true))) return "hidden";
    if (site === "tiktok" && cfg.ttBgPlay === true) return "visible";
    if (site === "facebook" && /(?:^|\.)facebook\.com$/i.test(String(host || "")) && cfg.fbNoRefresh === true) return "visible";
    return null;
  }

  // ------------------------------------------------------------------ Worker / SharedWorker (Instagram, Messenger)
  // Instagram gửi "đã đọc tin nhắn" (useIGDMarkThreadAsReadValidationMutation) từ trong 1 SharedWorker – nơi hook của trang không
  // với tới. Tiện ích tạo worker bằng 1 đoạn mở đầu nhỏ (blob cùng nguồn): vá fetch / XHR của worker rồi importScripts() đúng file
  // gốc. Worker dạng module, khác nguồn hoặc trình duyệt không cho blob -> tạo worker gốc như cũ (không bao giờ làm hỏng trang).
  var WORKER_SEEN = "(?:Mark[A-Za-z0-9]*(?:Read|Seen)[A-Za-z0-9]*Mutation|MarkThreadAsRead|markThreadRead|IGDMarkThread|" +
    "[A-Za-z0-9]*Typing(?:Indicator)?[A-Za-z0-9]*Mutation|mark_?(?:thread_?)?(?:seen|read)\\b|read_?receipt|/direct_v2/[^?]*/seen)";
  var WORKER_STORY = "(?:(?:Stor(?:y|ies)|Reel)[A-Za-z0-9_]*Seen[A-Za-z0-9_]*Mutation|viewSeenAt|stor(?:y|ies)UpdateSeenState|/api/v1/(?:stories/reel|media)/seen)";

  /**
   * Đoạn mở đầu chạy TRONG worker (chuỗi mã nguồn, hàm thuần – có kiểm thử). flags: { dm, story }.
   * Worker tạo từ blob có địa chỉ gốc là blob: -> đường dẫn tương đối ("/api/graphql") trong mã gốc sẽ hỏng. Đoạn mở đầu
   * luôn đổi đường dẫn tương đối của fetch / Request / XHR / importScripts / WebSocket / EventSource về đúng địa chỉ file gốc.
   */
  function workerPrelude(scriptUrl, flags) {
    var pats = [];
    if (flags && flags.dm) pats.push(WORKER_SEEN);
    if (flags && flags.story) pats.push(WORKER_STORY);
    var base = "(function(){try{var B=" + JSON.stringify(String(scriptUrl)) + ";" +
      "var abs=function(u){try{return typeof u==='string'?new URL(u,B).href:u}catch(e){return u}};" +
      "var R=self.Request;if(typeof R==='function'){var R2=function(i,o){return arguments.length>1?new R(abs(i),o):new R(abs(i))};R2.prototype=R.prototype;self.Request=R2}" +
      "var I=self.importScripts;if(typeof I==='function')self.importScripts=function(){return I.apply(self,Array.prototype.map.call(arguments,abs))};" +
      "['WebSocket','EventSource'].forEach(function(k){var C=self[k];if(typeof C!=='function')return;var C2=function(u,o){return arguments.length>1?new C(abs(u),o):new C(abs(u))};C2.prototype=C.prototype;" +
      "for(var x in C)try{C2[x]=C[x]}catch(e){}['CONNECTING','OPEN','CLOSING','CLOSED'].forEach(function(n){if(n in C)try{C2[n]=C[n]}catch(e){}});self[k]=C2});" +
      "var F0=self.fetch;if(typeof F0==='function')self.fetch=function(i,o){return arguments.length>1?F0.call(self,abs(i),o):F0.call(self,abs(i))};" +
      "var X0=self.XMLHttpRequest&&self.XMLHttpRequest.prototype;if(X0){var O0=X0.open;X0.open=function(m,u){var a=Array.prototype.slice.call(arguments);a[1]=abs(u);return O0.apply(this,a)}}" +
      "}catch(e){}})();";
    var head = "importScripts(" + JSON.stringify(String(scriptUrl)) + ");";
    if (!pats.length) return base + head;
    return base + "(function(){try{" +
      "var re=new RegExp(" + JSON.stringify(pats.join("|")) + ",'i');" +
      "var FAKE='{\"data\":{},\"status\":\"ok\"}';" +
      "var txt=function(b){try{if(b==null)return'';if(typeof b==='string')return b.slice(0,65536);" +
      "if(typeof URLSearchParams!=='undefined'&&b instanceof URLSearchParams)return b.toString().slice(0,65536);" +
      "if(typeof FormData!=='undefined'&&b instanceof FormData){var o=[];b.forEach(function(v,k){o.push(k+'='+(typeof v==='string'?v:''))});return o.join('&').slice(0,65536)}" +
      "if(b instanceof ArrayBuffer||ArrayBuffer.isView(b))return new TextDecoder().decode(b).slice(0,65536)}catch(e){}return''};" +
      "var hit=function(u,b,n){var s=String(u||'')+'\\n'+txt(b)+'\\n'+String(n||'');try{s+='\\n'+decodeURIComponent(s)}catch(e){}return re.test(s)};" +
      "var F=self.fetch;if(typeof F==='function')self.fetch=function(i,o){try{var isR=typeof Request!=='undefined'&&i instanceof Request;" +
      "var u=isR?i.url:String(i);var h=o&&o.headers?o.headers:isR?i.headers:null;var n='';" +
      "try{n=h?(typeof h.get==='function'?h.get('x-fb-friendly-name'):(h['x-fb-friendly-name']||h['X-FB-Friendly-Name']))||'':''}catch(e){}" +
      "var go=function(b){return hit(u,b,n)?Promise.resolve(new Response(FAKE,{status:200,headers:{'content-type':'application/json'}})):F.call(self,i,o)};" +
      "if(o&&'body' in o)return go(o.body);if(isR&&i.method!=='GET'&&i.method!=='HEAD')return i.clone().text().then(go,function(){return F.call(self,i,o)});" +
      "return go('')}catch(e){return F.apply(self,arguments)}};" +
      "var X=self.XMLHttpRequest&&self.XMLHttpRequest.prototype;if(X){var oo=X.open,os=X.send,oh=X.setRequestHeader,M=new WeakMap();" +
      "X.open=function(m,u){M.set(this,{u:String(u),n:''});return oo.apply(this,arguments)};" +
      "X.setRequestHeader=function(k,v){try{if(String(k).toLowerCase()==='x-fb-friendly-name'){var r=M.get(this);if(r)r.n=String(v)}}catch(e){}return oh.apply(this,arguments)};" +
      "X.send=function(b){var r=M.get(this);if(r&&hit(r.u,b,r.n)){var x=this;try{Object.defineProperty(x,'readyState',{value:4});" +
      "Object.defineProperty(x,'status',{value:200});Object.defineProperty(x,'responseText',{value:FAKE});Object.defineProperty(x,'response',{value:FAKE})}catch(e){}" +
      "setTimeout(function(){['readystatechange','load','loadend'].forEach(function(t){try{x.dispatchEvent(new Event(t))}catch(e){}})},0);return}" +
      "return os.apply(this,arguments)}}" +
      "}catch(e){}})();" + head;
  }

  /** Có nên bọc worker này? Chỉ worker cổ điển, cùng nguồn với trang (blob cần cùng nguồn để importScripts / cookie). */
  function wrapWorkerUrl(url, base, opts) {
    try {
      if (opts && typeof opts === "object" && opts.type === "module") return null;
      var u = new URL(String(url), base);
      var b = new URL(base);
      if (u.protocol !== "https:" || u.origin !== b.origin) return null;
      return u.href;
    } catch (e) { return null; }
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
    headerGet: headerGet, friendlyName: friendlyName, gwFrames: gwFrames, gwWrite: gwWrite, gwRewrite: gwRewrite,
    gwDoneFrame: gwDoneFrame, readJson: readJson, writeJson: writeJson, chatRoute: chatRoute, pageMode: pageMode,
    workerPrelude: workerPrelude, wrapWorkerUrl: wrapWorkerUrl,
  };
  if (typeof module === "object" && module && module.exports) {
    module.exports = api; // kiểm thử (Node) – không cài hook
    return;
  }
  if (typeof window === "undefined" || window.__tdAnDanhOn) return;
  Object.defineProperty(window, "__tdAnDanhOn", { value: true });

  // ------------------------------------------------------------------ cài hook trong trang
  // Mặc định BẬT ngay từ đầu (document_start) – cấu hình thật từ popup tới ngay sau qua sự kiện.
  // v1.6: tin nhắn (Messenger / Instagram) BẬT sẵn như story.
  var cfg = {
    igStory: true, fbStory: true, ttStory: true, ttStats: true, ttBgPlay: false, ttAudio: false,
    igDm: true, fbDm: true, dmShield: true, guardReact: true, cleanLinks: true,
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
        igDm: c.igDm !== false, fbDm: c.fbDm !== false, dmShield: c.dmShield !== false,
        guardReact: c.guardReact !== false, cleanLinks: c.cleanLinks !== false,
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
  function confirmReact(url, body, fname) {
    if (!reactGuard(host, url, body, cfg, fname) || Date.now() < allowUntil) return true;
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

  // Trạng thái tab báo cho trang (pageMode): "visible" – TikTok phát nền / Facebook không tự tải lại News Feed khi quay lại;
  // "hidden" – trang tin nhắn Messenger / Instagram tưởng tab đang ẩn nên không gửi "đã xem". Chỉ chặn sự kiện của CẢ TRANG
  // (không đụng focus / blur của ô nhập liệu). Đổi trang trong cùng tab (SPA) -> tính lại theo đường dẫn hiện tại.
  var mode = function () { return pageMode(host, location.pathname, cfg); };
  if (siteOf(host) && typeof Document !== "undefined" && typeof window.addEventListener === "function") {
    var realHidden = Object.getOwnPropertyDescriptor(Document.prototype, "hidden");
    var realState = Object.getOwnPropertyDescriptor(Document.prototype, "visibilityState");
    if (realHidden && realState && realHidden.get && realState.get) try {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        get: function () {
          var m = mode();
          return m === "hidden" ? true : m === "visible" ? false : realHidden.get.call(document);
        },
      });
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: function () {
          var m = mode();
          return m === "hidden" ? "hidden" : m === "visible" ? "visible" : realState.get.call(document);
        },
      });
    } catch (e) { /* trình duyệt không cho -> bỏ qua */ }
    var VISIBLE_EVENTS = isTikTok ? ["visibilitychange", "blur", "pagehide"]
      : ["visibilitychange", "blur", "focus", "pagehide", "pageshow", "freeze", "resume"];
    var HIDDEN_EVENTS = ["visibilitychange", "focus", "blur", "pageshow", "resume"];
    var stopPage = function (e) {
      if (!e.isTrusted || (e.target !== document && e.target !== window)) return;
      var m = mode();
      if ((m === "visible" && VISIBLE_EVENTS.indexOf(e.type) >= 0) || (m === "hidden" && HIDDEN_EVENTS.indexOf(e.type) >= 0)) {
        e.stopImmediatePropagation();
      }
    };
    ["visibilitychange", "blur", "focus", "pagehide", "pageshow", "freeze", "resume"].forEach(function (ev) {
      window.addEventListener(ev, stopPage, true);
      if (ev === "visibilitychange" || ev === "freeze" || ev === "resume") document.addEventListener(ev, stopPage, true);
    });
    if (!isTikTok && typeof document.hasFocus === "function") {
      var realFocus = document.hasFocus;
      try {
        Object.defineProperty(document, "hasFocus", {
          configurable: true, writable: true,
          value: function () {
            var m = mode();
            return m === "hidden" ? false : m === "visible" ? true : realFocus.call(document);
          },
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

  // Worker / SharedWorker (Instagram, Facebook, Messenger): vá fetch / XHR bên trong worker (cài đặt lấy lúc tạo worker)
  var site0 = siteOf(host);
  if ((site0 === "instagram" || site0 === "facebook") && typeof Blob === "function" && typeof URL === "function" && URL.createObjectURL) {
    ["Worker", "SharedWorker"].forEach(function (kind) {
      var Orig = window[kind];
      if (typeof Orig !== "function") return;
      var Wrapped = function (url, opts) {
        if (!(this instanceof Wrapped)) return Orig.apply(this, arguments);
        var real = cfg.paused ? null : wrapWorkerUrl(url, location.href, opts);
        var flags = { dm: site0 === "instagram" ? cfg.igDm === true : cfg.fbDm === true, story: site0 === "instagram" ? cfg.igStory !== false : cfg.fbStory !== false };
        if (real && (flags.dm || flags.story)) {
          try {
            var blobUrl = URL.createObjectURL(new Blob([workerPrelude(real, flags)], { type: "text/javascript" }));
            var w = arguments.length > 1 ? new Orig(blobUrl, opts) : new Orig(blobUrl);
            setTimeout(function () { try { URL.revokeObjectURL(blobUrl); } catch (e) { /* bỏ qua */ } }, 30000);
            return w;
          } catch (e) { /* CSP chặn blob -> worker gốc */ }
        }
        return arguments.length > 1 ? new Orig(url, opts) : new Orig(url);
      };
      Wrapped.prototype = Orig.prototype;
      try {
        Object.defineProperty(Wrapped, "name", { value: kind });
        Wrapped.toString = function () { return Orig.toString(); };
        window[kind] = Wrapped;
      } catch (e) { /* bỏ qua */ }
    });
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
      var fname = "";
      try { fname = headerGet(init && init.headers ? init.headers : isReq ? input.headers : null, "x-fb-friendly-name"); } catch (e) { fname = ""; }
      var body = Promise.resolve("");
      try {
        if (init && init.body !== undefined && init.body !== null) body = Promise.resolve(bodyText(init.body));
        else if (isReq && !/^(?:GET|HEAD)$/i.test(String(method)) && !input.bodyUsed) {
          body = input.clone().text().catch(function () { return ""; });
        }
      } catch (e) { body = Promise.resolve(""); } // than đã đọc / luồng không sao chép được -> coi như rỗng, KHÔNG làm hỏng fetch
      return body.then(function (text) {
        var name = friendlyName(fname ? [["x-fb-friendly-name", fname]] : null, text);
        var rule = match(host, url, text, cfg, method, name);
        if (!rule && !confirmReact(url, text, name)) rule = "react-cancel";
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
    var origSetHeader = XHR.setRequestHeader;
    XHR.open = function (method, url) {
      reqs.set(this, { method: String(method || "GET"), url: String(url), fname: "" });
      return origOpen.apply(this, arguments);
    };
    // Tên truy vấn GraphQL có thể CHỈ nằm ở header X-FB-Friendly-Name -> ghi nhớ để so khớp lúc gửi
    if (typeof origSetHeader === "function") XHR.setRequestHeader = function (name, value) {
      try {
        if (String(name).toLowerCase() === "x-fb-friendly-name") {
          var r0 = reqs.get(this);
          if (r0) r0.fname = String(value || "").slice(0, 200);
        }
      } catch (e) { /* bỏ qua */ }
      return origSetHeader.apply(this, arguments);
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
      var name = friendlyName(r.fname ? [["x-fb-friendly-name", r.fname]] : null, text);
      var rule = match(host, r.url, text, cfg, r.method, name);
      if (!rule && !confirmReact(r.url, text, name)) {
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
      var bt = bodyText(data);
      var rule = match(host, url, bt, cfg, "POST", friendlyName(null, bt));
      if (rule) {
        blocked(rule);
        return true;
      }
      return origBeacon(url, data);
    };
  }

  // WebSocket (tin nhắn Messenger / Instagram)
  //  1. socket gateway (Messenger 2026): bỏ riêng tác vụ "đã đọc", tắt "đang nhập", rồi báo trang "đã xong" khi máy chủ xác nhận;
  //  2. gói MQTT cũ (edge-chat): bỏ / đổi riêng tác vụ "đã xem"; khung CHỈ chứa "đã xem" / "đang nhập" -> không gửi.
  var WS = window.WebSocket && window.WebSocket.prototype;
  if (WS && typeof WS.send === "function" && siteOf(host) !== "tiktok") {
    var origWsSend = WS.send;
    var decoder = typeof TextDecoder !== "undefined" ? new TextDecoder("utf-8") : null;
    var pending = new WeakMap(); // socket -> Map(luồng -> tác vụ chờ báo "đã xong")
    var bytesOf = function (data) {
      if (data instanceof ArrayBuffer) return new Uint8Array(data);
      if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      return null;
    };
    var answerPage = function (sock, streams, data) {
      var u8 = bytesOf(data);
      var frames = u8 && gwFrames(u8);
      if (!frames) return;
      frames.forEach(function (f) {
        var ans = f.type === GW_ACK ? streams.get(f.stream) : null;
        if (!ans) return;
        streams.delete(f.stream);
        var out = gwDoneFrame(ans);
        var payload = sock.binaryType === "blob" && typeof Blob === "function" ? new Blob([out]) : out.buffer;
        try { sock.dispatchEvent(new MessageEvent("message", { data: payload })); } catch (e) { /* bỏ qua */ }
      });
    };
    var expectAck = function (sock, answers) {
      try {
        var streams = pending.get(sock);
        if (!streams) {
          streams = new Map();
          pending.set(sock, streams);
          // gắn SAU bộ nghe của trang -> trang đã thấy luồng mở trước khi nhận "đã xong"
          sock.addEventListener("message", function (ev) {
            try {
              if (!streams.size || !ev.isTrusted) return;
              if (typeof Blob === "function" && ev.data instanceof Blob) {
                ev.data.arrayBuffer().then(function (ab) { answerPage(sock, streams, ab); }, function () { /* bỏ qua */ });
              } else {
                answerPage(sock, streams, ev.data);
              }
            } catch (e) { /* bỏ qua */ }
          });
        }
        answers.forEach(function (a) { streams.set(a.stream, a); });
      } catch (e) { /* bỏ qua */ }
    };
    WS.send = function (data) {
      try {
        var raw = (cfg.fbDm || cfg.igDm) && typeof data !== "string" ? bytesOf(data) : null;
        if (raw && raw.length < 1048576 && gwFrames(raw)) {
          var gw = gwRewrite(host, raw, cfg);
          if (!gw) return origWsSend.apply(this, arguments); // socket gateway, không có gì cần sửa -> gửi nguyên
          blocked(siteOf(host) === "instagram" ? "ig-msg" : "fb-msg");
          var sent = origWsSend.call(this, data instanceof ArrayBuffer ? gw.bytes.buffer : gw.bytes);
          if (gw.answers.length) expectAck(this, gw.answers);
          return sent;
        }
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
