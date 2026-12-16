/*
 * Ẩn danh – Website của Trọng Đại · tt-core.js: hàm thuần dùng chung cho các tính năng TikTok (có kiểm thử).
 * Chạy trong content script (ISOLATED), service worker (importScripts) và Node (kiểm thử).
 *  - Rút gọn dữ liệu video từ phản hồi của chính trang TikTok (không gọi máy chủ nào khác).
 *  - Số liệu kênh, xuất CSV, đổi phụ đề WebVTT -> SRT, bộ lọc từ khoá, bộ cân bằng âm 10 dải, thống kê thời gian xem.
 */
(function (root) {
  "use strict";

  // ------------------------------------------------------------------ dữ liệu video

  var num = function (v) {
    var n = typeof v === "string" ? Number(v.replace(/[^\d.]/g, "")) : Number(v);
    return isFinite(n) && n >= 0 ? n : 0;
  };
  var str = function (v, max) { return typeof v === "string" ? v.slice(0, max || 500) : typeof v === "number" ? String(v) : ""; };
  var isId = function (v) { return /^\d{6,25}$/.test(String(v || "")); };
  var urlOk = function (u) { return typeof u === "string" && /^https:\/\//i.test(u) ? u : ""; };
  var firstUrl = function (o) {
    if (!o) return "";
    if (typeof o === "string") return urlOk(o);
    var list = o.UrlList || o.urlList || o.url_list;
    if (Array.isArray(list)) for (var i = 0; i < list.length; i++) if (urlOk(list[i])) return list[i];
    return "";
  };

  /** Rút gọn 1 video TikTok (itemStruct của web) -> đối tượng nhỏ, chỉ giữ thứ dùng tới. Không phải video -> null. */
  function compactItem(raw) {
    if (!raw || typeof raw !== "object" || !isId(raw.id)) return null;
    var v = raw.video && typeof raw.video === "object" ? raw.video : null;
    var img = raw.imagePost && Array.isArray(raw.imagePost.images) ? raw.imagePost.images : null;
    if (!v && !img) return null;
    var a = raw.author && typeof raw.author === "object" ? raw.author : {};
    var author = str(a.uniqueId || raw.author || "", 40).replace(/[^\w.]/g, "");
    var s = raw.stats || {};
    var s2 = raw.statsV2 || {};
    var pick = function (k1, k2) { return Math.max(num(s[k1]), num(s2[k2 || k1])); };

    var urls = [];
    var add = function (u) { if (u && urls.indexOf(u) < 0) urls.push(u); };
    var best = null;
    if (v && Array.isArray(v.bitrateInfo)) {
      var sorted = v.bitrateInfo.slice().sort(function (x, y) { return num(y.Bitrate) - num(x.Bitrate); });
      for (var i = 0; i < sorted.length; i++) {
        var p = sorted[i].PlayAddr || {};
        var list = p.UrlList || [];
        for (var j = 0; j < list.length; j++) add(urlOk(list[j]));
        if (!best) best = sorted[i];
      }
    }
    if (v) { add(urlOk(v.playAddr)); add(urlOk(v.downloadAddr)); }

    var tags = [];
    (raw.textExtra || []).forEach(function (t) { if (t && t.hashtagName && tags.indexOf(t.hashtagName) < 0) tags.push(str(t.hashtagName, 60)); });
    (raw.challenges || []).forEach(function (c) { if (c && c.title && tags.indexOf(c.title) < 0) tags.push(str(c.title, 60)); });

    var subs = [];
    if (v && Array.isArray(v.subtitleInfos)) {
      v.subtitleInfos.forEach(function (x) {
        var u = urlOk(x && x.Url);
        if (u) subs.push({ lang: str(x.LanguageCodeName || x.LanguageID || "", 20), url: u, format: str(x.Format || "webvtt", 20).toLowerCase() });
      });
    }

    var m = raw.music && typeof raw.music === "object" ? raw.music : {};
    var bp = best && best.PlayAddr ? best.PlayAddr : {};
    return {
      id: String(raw.id),
      author: author,
      nickname: str(a.nickname, 80),
      desc: str(raw.desc, 2200),
      createTime: num(raw.createTime),
      duration: v ? num(v.duration) : 0,
      width: num(bp.Width) || (v ? num(v.width) : 0),
      height: num(bp.Height) || (v ? num(v.height) : 0),
      bitrate: best ? num(best.Bitrate) : v ? num(v.bitrate) : 0,
      codec: best ? str(best.CodecType, 30) : v ? str(v.codecType, 30) : "",
      size: num(bp.DataSize),
      video: urls.slice(0, 8),
      cover: v ? urlOk(v.originCover) || urlOk(v.cover) : "",
      music: urlOk(m.playUrl),
      musicTitle: str(m.title, 120),
      musicAuthor: str(m.authorName, 80),
      images: img ? img.map(function (x) { return firstUrl(x && x.imageURL); }).filter(Boolean).slice(0, 35) : [],
      stats: { plays: pick("playCount"), likes: pick("diggCount"), comments: pick("commentCount"), shares: pick("shareCount"), saves: pick("collectCount") },
      hashtags: tags.slice(0, 30),
      subtitles: subs.slice(0, 10),
      isAd: raw.isAd === true,
    };
  }

  /** Tìm mọi video trong 1 phản hồi JSON của TikTok (itemList, items, itemInfo.itemStruct, ... – duyệt có giới hạn). */
  function extractItems(json, limit) {
    var out = [];
    var seen = {};
    var max = limit || 200;
    (function walk(node, depth) {
      if (!node || typeof node !== "object" || depth > 7 || out.length >= max) return;
      if (Array.isArray(node)) {
        for (var i = 0; i < node.length && i < 300; i++) walk(node[i], depth + 1);
        return;
      }
      if (isId(node.id) && (node.video || node.imagePost) && node.author) {
        var c = compactItem(node);
        if (c && !seen[c.id]) { seen[c.id] = 1; out.push(c); }
        return;
      }
      for (var k in node) if (Object.prototype.hasOwnProperty.call(node, k)) walk(node[k], depth + 1);
    })(json, 0);
    return out;
  }

  /** Dữ liệu dựng sẵn trong HTML trang video (thẻ __UNIVERSAL_DATA_FOR_REHYDRATION__) -> danh sách video. */
  function parseRehydration(html) {
    var m = /<script[^>]+id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/.exec(String(html || ""));
    if (!m) return [];
    try {
      return extractItems(JSON.parse(m[1]));
    } catch (e) {
      return [];
    }
  }

  /** Link TikTok trong đoạn văn bản dán vào (tiktok.com, vm./vt./m.tiktok.com). Không phải TikTok -> "". */
  function tiktokLink(text) {
    var m = /https?:\/\/(?:[a-z0-9-]+\.)*tiktok\.com\/[^\s"'<>]*/i.exec(String(text || ""));
    if (!m) {
      var bare = /(?:^|\s)((?:www\.|vm\.|vt\.|m\.)?tiktok\.com\/[^\s"'<>]+)/i.exec(String(text || ""));
      if (!bare) return "";
      m = ["https://" + bare[1]];
    }
    var u = m[0].replace(/[),.;]+$/, "");
    return /^https?:\/\/(?:(?:www|m|vm|vt)\.)?tiktok\.com\//i.test(u) ? u.replace(/^http:/i, "https:") : "";
  }

  /** Link chuẩn của video / bài ảnh trên TikTok. */
  function videoLink(x) {
    var kind = x && x.images && x.images.length && !x.duration ? "photo" : "video";
    return "https://www.tiktok.com/@" + String((x && x.author) || "").replace(/[^\w.]/g, "") + "/" + kind + "/" + String((x && x.id) || "").replace(/\D/g, "");
  }

  /** 2 địa chỉ có cùng là 1 file media không (bỏ query / chữ ký hết hạn, so tên máy + đường dẫn hoặc chỉ đường dẫn). */
  function sameMedia(a, b) {
    var path = function (u) {
      var m = /^https:\/\/[^/?#]+(\/[^?#]*)/i.exec(String(u || ""));
      return m && m[1].length > 8 ? m[1] : "";
    };
    var pa = path(a);
    return pa !== "" && pa === path(b);
  }

  /** Tên file an toàn cho video / nhạc / ảnh / phụ đề: tiktok_@tacgia_ma[_hauto].ext */
  function assetName(author, id, ext, suffix) {
    var a = /^[A-Za-z0-9._]{1,30}$/.test(String(author || "")) ? "@" + author + "_" : "";
    var v = isId(id) ? String(id) : "video";
    var e = /^(mp4|mp3|m4a|jpg|jpeg|png|webp|srt|csv|json|txt)$/.test(String(ext || "")) ? ext : "bin";
    var sfx = String(suffix || "").replace(/[^\w-]/g, "").slice(0, 20);
    return "tiktok_" + a + v + (sfx ? "_" + sfx : "") + "." + e;
  }

  // ------------------------------------------------------------------ cài đặt công cụ TikTok

  var SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];
  var DEFAULT_TT = {
    speed: 1, pip: false, clean: false, autoPause: false,
    eq: "flat", eqCustom: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], boost: 100, limiter: true, d8: false,
    kwVideo: "", kwComment: "", timer: true, limitMin: 0,
  };

  /** Chuẩn hoá cài đặt (dữ liệu cũ / sai kiểu -> mặc định; giới hạn khoảng an toàn). */
  function normSettings(raw) {
    var r = raw && typeof raw === "object" ? raw : {};
    var o = {};
    var clamp = function (v, lo, hi, d) { v = Number(v); return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
    o.speed = clamp(r.speed, 0.25, 4, 1);
    o.pip = r.pip === true;
    o.clean = r.clean === true;
    o.autoPause = r.autoPause === true;
    o.eq = r.eq === "custom" || PRESETS[r.eq] ? r.eq : "flat";
    o.eqCustom = eqGains("custom", Array.isArray(r.eqCustom) ? r.eqCustom : DEFAULT_TT.eqCustom);
    o.boost = Math.round(clamp(r.boost, 0, 200, 100));
    o.limiter = r.limiter !== false;
    o.d8 = r.d8 === true;
    o.kwVideo = typeof r.kwVideo === "string" ? r.kwVideo.slice(0, 2000) : "";
    o.kwComment = typeof r.kwComment === "string" ? r.kwComment.slice(0, 2000) : "";
    o.timer = r.timer !== false;
    o.limitMin = Math.round(clamp(r.limitMin, 0, 1440, 0));
    return o;
  }

  // ------------------------------------------------------------------ số liệu kênh

  function median(arr) {
    if (!arr.length) return 0;
    var s = arr.slice().sort(function (a, b) { return a - b; });
    var mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }

  /** Tỷ lệ tương tác (%) = (thích + bình luận + chia sẻ) / lượt xem. */
  function er(it) {
    var p = it.stats.plays;
    return p > 0 ? ((it.stats.likes + it.stats.comments + it.stats.shares) / p) * 100 : 0;
  }

  /** Số liệu tổng hợp của các video đã tải trên trang cá nhân. tz: hàm (Date) -> giờ / thứ (mặc định giờ máy). */
  function analytics(items, now) {
    var list = (items || []).filter(function (x) { return x && x.stats; });
    var plays = list.map(function (x) { return x.stats.plays; });
    var med = median(plays);
    var tags = {};
    var hours = new Array(24).fill(0);
    var days = new Array(7).fill(0);
    var times = [];
    list.forEach(function (x) {
      x.hashtags.forEach(function (t) { var k = t.toLowerCase(); tags[k] = (tags[k] || 0) + 1; });
      if (x.createTime > 0) {
        var d = new Date(x.createTime * 1000);
        hours[d.getHours()]++;
        days[d.getDay()]++;
        times.push(x.createTime);
      }
    });
    var ers = list.filter(function (x) { return x.stats.plays > 0; }).map(er);
    var spanDays = times.length > 1 ? (Math.max.apply(null, times) - Math.min.apply(null, times)) / 86400 : 0;
    var topHours = hours.map(function (c, h) { return { hour: h, count: c }; }).filter(function (x) { return x.count > 0; })
      .sort(function (a, b) { return b.count - a.count || a.hour - b.hour; }).slice(0, 3);
    return {
      count: list.length,
      totalPlays: plays.reduce(function (a, b) { return a + b; }, 0),
      medianPlays: med,
      medianLikes: median(list.map(function (x) { return x.stats.likes; })),
      avgER: ers.length ? ers.reduce(function (a, b) { return a + b; }, 0) / ers.length : 0,
      viral: med > 0 ? list.filter(function (x) { return x.stats.plays >= med * 3; }).sort(function (a, b) { return b.stats.plays - a.stats.plays; }).slice(0, 5) : [],
      topHashtags: Object.keys(tags).map(function (k) { return { tag: k, count: tags[k] }; }).sort(function (a, b) { return b.count - a.count || (a.tag < b.tag ? -1 : 1); }).slice(0, 10),
      topHours: topHours,
      days: days,
      perWeek: spanDays >= 1 ? (times.length / spanDays) * 7 : times.length,
      newest: times.length ? Math.max.apply(null, times) : 0,
      generatedAt: (now instanceof Date ? now : new Date()).toISOString(),
    };
  }

  var CSV_HEAD = ["id", "link", "dang_luc", "mo_ta", "luot_xem", "thich", "binh_luan", "chia_se", "luu", "tuong_tac_pct", "thoi_luong_s", "hashtag", "am_thanh"];

  function csvCell(v) {
    var s = String(v === undefined || v === null ? "" : v);
    // chặn công thức khi mở bằng Excel / Sheets (=, +, -, @ ở đầu ô)
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  /** Bảng CSV (UTF-8 có BOM để Excel đọc đúng tiếng Việt). */
  function toCSV(items) {
    var rows = [CSV_HEAD.join(",")];
    (items || []).forEach(function (x) {
      rows.push([
        x.id, videoLink(x),
        x.createTime ? new Date(x.createTime * 1000).toISOString() : "",
        x.desc.replace(/\s+/g, " "), x.stats.plays, x.stats.likes, x.stats.comments, x.stats.shares, x.stats.saves,
        er(x).toFixed(2), x.duration, x.hashtags.join(" "), x.musicTitle,
      ].map(csvCell).join(","));
    });
    return "\ufeff" + rows.join("\r\n") + "\r\n";
  }

  // ------------------------------------------------------------------ phụ đề

  function srtTime(t) {
    var m = /^(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})$/.exec(t.trim());
    if (!m) return "";
    var pad = function (n, w) { n = String(n); while (n.length < w) n = "0" + n; return n; };
    return pad(m[1] || 0, 2) + ":" + pad(m[2], 2) + ":" + m[3] + "," + (m[4] + "00").slice(0, 3); // ".05" = 050 ms
  }

  /** WebVTT -> SRT (bỏ tiêu đề, NOTE / STYLE, thiết lập vị trí cue; đánh số lại). */
  function vttToSrt(vtt) {
    var blocks = String(vtt || "").replace(/\r/g, "").split(/\n{2,}/);
    var out = [];
    blocks.forEach(function (b) {
      var lines = b.split("\n").filter(function (l) { return l.trim() !== ""; });
      var i = lines.findIndex(function (l) { return l.indexOf("-->") >= 0; });
      if (i < 0) return;
      var parts = lines[i].split("-->");
      var a = srtTime(parts[0]);
      var z = srtTime((parts[1] || "").trim().split(/\s+/)[0] || "");
      var text = lines.slice(i + 1).join("\n").replace(/<[^>]+>/g, "").trim();
      if (!a || !z || !text) return;
      out.push(out.length + 1 + "\n" + a + " --> " + z + "\n" + text);
    });
    return out.length ? out.join("\n\n") + "\n" : "";
  }

  // ------------------------------------------------------------------ bộ lọc từ khoá

  var fold = function (s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
  };

  /** "a, b\nc" -> ["a","b","c"] (bỏ dấu, chữ thường, tối đa 50 từ, mỗi từ 2–60 ký tự). */
  function parseKeywords(text) {
    var out = [];
    String(text || "").split(/[,\n;]+/).forEach(function (k) {
      var f = fold(k).trim().replace(/\s+/g, " ");
      if (f.length >= 2 && f.length <= 60 && out.indexOf(f) < 0) out.push(f);
    });
    return out.slice(0, 50);
  }

  /** Văn bản có chứa từ khoá nào không (không phân biệt dấu / hoa thường). Trả từ khoá khớp hoặc "". */
  function matchKeyword(text, keywords) {
    if (!keywords || !keywords.length) return "";
    var t = fold(text);
    for (var i = 0; i < keywords.length; i++) if (t.indexOf(keywords[i]) >= 0) return keywords[i];
    return "";
  }

  // ------------------------------------------------------------------ bộ cân bằng âm (10 dải ISO)

  var BANDS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  var PRESETS = {
    flat: { name: "Gốc (tắt)", g: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
    bass: { name: "Tăng bass", g: [7, 6, 5, 3, 1, 0, 0, 0, 0, 0] },
    bassLess: { name: "Giảm bass", g: [-6, -5, -4, -2, 0, 0, 0, 0, 0, 0] },
    treble: { name: "Tăng treble", g: [0, 0, 0, 0, 0, 1, 2, 4, 5, 6] },
    vocal: { name: "Giọng nói rõ", g: [-3, -3, -2, 0, 2, 4, 4, 3, 1, 0] },
    podcast: { name: "Podcast", g: [-6, -4, -1, 1, 3, 4, 3, 1, -1, -3] },
    pop: { name: "Pop", g: [-1, 1, 3, 4, 3, 0, -1, -1, 1, 2] },
    rock: { name: "Rock", g: [5, 4, 2, -1, -2, -1, 2, 3, 4, 4] },
    edm: { name: "Nhạc điện tử", g: [6, 5, 2, 0, -2, 1, 1, 3, 4, 5] },
    hiphop: { name: "Hip-hop", g: [6, 5, 2, 3, -1, -1, 1, 0, 2, 3] },
    acoustic: { name: "Acoustic", g: [3, 3, 2, 1, 2, 2, 3, 3, 2, 1] },
    classical: { name: "Cổ điển", g: [4, 3, 2, 1, -1, -1, 0, 2, 3, 4] },
    piano: { name: "Piano", g: [1, 0, 0, 2, 3, 1, 3, 4, 2, 2] },
    night: { name: "Đêm khuya (nhỏ mà rõ)", g: [-4, -3, -1, 1, 2, 3, 2, 1, -1, -3] },
    laptop: { name: "Loa laptop", g: [-8, -6, -2, 2, 3, 3, 2, 2, 3, 2] },
    earbuds: { name: "Tai nghe nhét tai", g: [3, 2, 0, -1, 0, 1, 2, 3, 2, 1] },
  };

  /** Độ lợi 10 dải theo cài đặt: preset có sẵn hoặc "custom" (gain tự chỉnh). Giới hạn ±12 dB. */
  function eqGains(preset, custom) {
    var g = preset === "custom" ? custom : PRESETS[preset] ? PRESETS[preset].g : PRESETS.flat.g;
    return BANDS.map(function (_, i) {
      var v = Number(g && g[i]);
      return isFinite(v) ? Math.max(-12, Math.min(12, v)) : 0;
    });
  }

  /** Giảm trước (dB) để tránh vỡ tiếng khi tăng dải: -(dải dương lớn nhất) × 0,6. */
  function preamp(gains) {
    var mx = Math.max.apply(null, [0].concat(gains));
    return mx > 0 ? -Math.round(mx * 6) / 10 : 0;
  }

  // ------------------------------------------------------------------ thống kê thời gian xem

  function dayKey(d) {
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }

  /** Cộng giây xem vào ngày hiện tại, giữ tối đa `keep` ngày gần nhất. Trả bản mới (không sửa bản cũ). */
  function addWatch(stats, seconds, now, keep) {
    var out = {};
    var key = dayKey(now instanceof Date ? now : new Date());
    var keys = Object.keys(stats || {}).filter(function (k) { return /^\d{4}-\d{2}-\d{2}$/.test(k); }).sort().reverse().slice(0, (keep || 30) - 1);
    keys.forEach(function (k) { out[k] = num(stats[k]); });
    out[key] = num((stats || {})[key]) + Math.max(0, Math.round(seconds));
    return out;
  }

  /** "1 giờ 5 phút" / "12 phút" / "40 giây". */
  function fmtDuration(sec) {
    sec = Math.max(0, Math.round(num(sec)));
    if (sec < 60) return sec + " giây";
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    return h ? h + " giờ" + (m ? " " + m + " phút" : "") : m + " phút";
  }

  /** 1234 -> "1,2 N", 1234567 -> "1,2 Tr", 2e9 -> "2 Tỷ" (cách viết gọn tiếng Việt). */
  function fmtCount(n) {
    n = num(n);
    var f = function (x, u) { return (Math.round(x * 10) / 10).toString().replace(".", ",") + " " + u; };
    if (n >= 1e9) return f(n / 1e9, "Tỷ");
    if (n >= 1e6) return f(n / 1e6, "Tr");
    if (n >= 1e4) return f(n / 1e3, "N");
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  /** Thêm 1 video vào lịch sử xem (mới nhất đầu, không trùng, tối đa `max`). */
  function pushHistory(list, entry, max) {
    if (!entry || !isId(entry.id)) return list || [];
    var out = [entry].concat((list || []).filter(function (x) { return x && x.id !== entry.id; }));
    return out.slice(0, max || 200);
  }

  var api = {
    compactItem: compactItem, extractItems: extractItems, parseRehydration: parseRehydration, tiktokLink: tiktokLink,
    videoLink: videoLink, sameMedia: sameMedia, assetName: assetName, SPEEDS: SPEEDS, DEFAULT_TT: DEFAULT_TT, normSettings: normSettings,
    median: median, er: er, analytics: analytics, toCSV: toCSV, vttToSrt: vttToSrt,
    parseKeywords: parseKeywords, matchKeyword: matchKeyword, fold: fold,
    BANDS: BANDS, PRESETS: PRESETS, eqGains: eqGains, preamp: preamp,
    dayKey: dayKey, addWatch: addWatch, fmtDuration: fmtDuration, fmtCount: fmtCount, pushHistory: pushHistory,
  };
  if (typeof module === "object" && module && module.exports) module.exports = api;
  else root.TDTT = api;
})(typeof self !== "undefined" ? self : this);
