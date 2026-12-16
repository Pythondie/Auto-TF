// Tien ich trinh duyet "Ẩn danh" (web/extension/an-danh) + dong goi .zip (lib/extension-pack.ts):
// quy tac chi chan dung yeu cau bao "da xem" story (khong chan tai story / trang), hook trong trang chan that (gia lap
// window), file zip hop le (giai nen duoc, manifest MV3 quyen toi thieu, du file manifest tham chieu), tat dinh.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import vm from "node:vm";
import { createRequire } from "node:module";

const HOOK = readFileSync(new URL("../extension/an-danh/hook.js", import.meta.url), "utf8");
const TT = readFileSync(new URL("../extension/an-danh/tiktok.js", import.meta.url), "utf8");
const BG = readFileSync(new URL("../extension/an-danh/background.js", import.meta.url), "utf8");
const require = createRequire(import.meta.url);
const core = require("../extension/an-danh/tt-core.js");
const pack = await import("../lib/extension-pack.ts");

function rules() {
  const mod = { exports: {} };
  vm.runInNewContext(HOOK, { module: mod, URLSearchParams, FormData, TextDecoder, ArrayBuffer });
  return mod.exports;
}

const TK = "www.tiktok.com";
/** Doi tuong tao trong vm (realm khac) -> doi tuong thuong de so sanh deepEqual. */
const plain = (o) => (o === undefined ? o : JSON.parse(JSON.stringify(o)));
const IG = "www.instagram.com";
const FB = "www.facebook.com";
const ON = { igStory: true, fbStory: true };

test("quy tac: chan bao 'da xem' story Instagram / Facebook, KHONG chan tai story hay yeu cau khac", () => {
  const { match } = rules();
  // Instagram GraphQL (form urlencoded nhu trang that)
  assert.equal(match(IG, "/graphql/query", "fb_api_req_friendly_name=PolarisStoriesV3SeenMutation&variables=%7B%22reelId%22%3A%221%22%7D", ON), "ig-story");
  assert.equal(match(IG, "/api/graphql", "variables={\"viewSeenAt\":1765000000}&doc_id=1", ON), "ig-story");
  assert.equal(match(IG, "https://www.instagram.com/api/v1/stories/reel/seen/", "reelMediaId=1", ON), "ig-story");
  // Facebook
  assert.equal(match(FB, "/api/graphql/", "fb_api_req_friendly_name=storiesUpdateSeenStateMutation&variables=%7B%7D", ON), "fb-story");
  // tai story / xem trang / nhan tin -> KHONG chan
  for (const body of ["fb_api_req_friendly_name=PolarisStoriesV3ReelPageGalleryQuery", "fb_api_req_friendly_name=PolarisFeedTimelineQuery", "fb_api_req_friendly_name=PolarisProfilePageContentQuery", "text=hello", ""]) {
    assert.equal(match(IG, "/graphql/query", body, ON), null, body);
  }
  for (const body of ["fb_api_req_friendly_name=StoriesViewerBucketPrefetcherMultiBucketsQuery", "fb_api_req_friendly_name=CometNewsFeedPaginationQuery", ""]) {
    assert.equal(match(FB, "/api/graphql/", body, ON), null, body);
  }
  assert.equal(match(IG, "/api/v1/stories/reel/seen_by/", "", ON), null, "duong dan gan giong nhung khac");
});

test("quy tac: dung trang moi chan, tat cong tac -> khong chan", () => {
  const { match, siteOf } = rules();
  const fbBody = "fb_api_req_friendly_name=storiesUpdateSeenStateMutation";
  const igBody = "fb_api_req_friendly_name=PolarisStoriesV3SeenMutation";
  assert.equal(match(IG, "/api/graphql/", fbBody, ON), null, "quy tac Facebook khong chay tren Instagram");
  assert.equal(match(FB, "/api/graphql/", igBody, ON), null);
  assert.equal(match("evil-instagram.com", "/graphql", igBody, ON), null);
  assert.equal(match("instagram.com.evil.net", "/graphql", igBody, ON), null);
  assert.equal(siteOf("m.facebook.com"), "facebook");
  assert.equal(siteOf("web.facebook.com"), "facebook");
  assert.equal(match(IG, "/graphql", igBody, { igStory: false, fbStory: true }), null);
  assert.equal(match(FB, "/graphql", fbBody, { igStory: true, fbStory: false }), null);
  assert.equal(match(IG, "/graphql", igBody, undefined), "ig-story", "mac dinh bat");
});

test("bodyText: chuoi, URLSearchParams, FormData, Uint8Array; kieu la -> rong", () => {
  const { bodyText } = rules();
  assert.equal(bodyText("a=1"), "a=1");
  assert.equal(bodyText(new URLSearchParams({ fb_api_req_friendly_name: "x" })), "fb_api_req_friendly_name=x");
  const fd = new FormData();
  fd.append("fb_api_req_friendly_name", "storiesUpdateSeenStateMutation");
  assert.match(bodyText(fd), /storiesUpdateSeenStateMutation/);
  assert.equal(bodyText(new TextEncoder().encode("viewSeenAt")), "viewSeenAt");
  assert.equal(bodyText(null), "");
  assert.equal(bodyText({}), "");
});

test("quy tac TikTok: chan POST bao da xem story (+ thong ke luot xem neu bat), khong chan GET / API khac / ten mien khac", () => {
  const { match, tiktokPath } = rules();
  const P = (url, cfg = ON) => match(TK, url, "", cfg, "POST");
  for (const u of ["/api/story/view/?aid=1988", "/api/v1/story/view", "https://www.tiktok.com/tiktok/v1/story/view/", "/tiktok/story/view", "/api/x/story/sec/?a=1", "//www.tiktok.com/api/story/view"]) {
    assert.equal(P(u), "tt-story", u);
  }
  for (const u of ["/api/item/stats/?aid=1988", "https://api16-normal-c-useast1a.tiktokv.com/aweme/v1/aweme/stats/"]) assert.equal(P(u), "tt-stats", u);
  // khong chan: tai story, danh sach story, binh luan, thich, theo doi, ten mien la
  for (const u of ["/api/story/item_list/", "/api/story/user_list/", "/api/comment/publish/", "/api/commit/item/digg/", "/api/commit/follow/user/", "/api/story/viewer_list/", "https://evil.com/api/story/view", "https://tiktok.com.evil.net/api/story/view"]) {
    assert.equal(P(u), null, u);
  }
  assert.equal(match(TK, "/api/story/view/", "", ON, "GET"), null, "chi POST");
  assert.equal(match(TK, "/api/story/view/", "", ON), null, "khong ro method = GET");
  assert.equal(P("/api/story/view/", { ttStory: false }), null);
  assert.equal(P("/api/item/stats/", { ttStats: false }), null);
  assert.equal(P("/api/story/view/", { ttStats: false }), "tt-story");
  assert.equal(match(IG, "/api/story/view/", "", ON, "POST"), null, "quy tac TikTok chi tren TikTok");
  assert.equal(tiktokPath("https://www.tiktok.com:443/api/x?y"), "/api/x?y");
  assert.equal(tiktokPath("https://example.com/api"), null);
});

/** Gia lap trang Instagram: chay hook.js nhu content script world MAIN, tra ve cac ham goc da bi goi. */
function fakePage(hostname, reply = "{\"real\":true}") {
  const sent = { fetch: [], xhr: [], beacon: [] };
  const document = new EventTarget();
  class XMLHttpRequest {
    open(method, url) { this.method = method; this.url = url; }
    send(body) { sent.xhr.push({ url: this.url, body }); }
  }
  const window = {
    fetch: async (input, init) => { sent.fetch.push({ input, init }); return new Response(reply); },
    XMLHttpRequest,
  };
  const navigator = { sendBeacon: (url, data) => { sent.beacon.push({ url, data }); return true; } };
  const ctx = { window, document, navigator, location: { hostname }, CustomEvent, Response, Request, URLSearchParams, FormData, TextDecoder, ArrayBuffer, WeakMap, JSON, Promise };
  vm.runInNewContext(HOOK, ctx);
  return { window, document, navigator, sent, XMLHttpRequest };
}

test("hook tren TikTok: chan POST story/view (fetch + XHR), tra JSON status_code 0; GET va API khac di qua", async () => {
  const page = fakePage(TK);
  const blocked = [];
  page.document.addEventListener("tdandanh:blocked", (e) => blocked.push(e.detail));
  const res = await page.window.fetch("/api/story/view/?aid=1988&item_id=1", { method: "POST", body: "" });
  assert.deepEqual(await res.json(), { status_code: 0, statusCode: 0, status_msg: "" });
  await page.window.fetch(new Request("https://www.tiktok.com/api/item/stats/", { method: "POST", body: "x=1" }));
  assert.equal(page.sent.fetch.length, 0);
  await page.window.fetch("/api/story/item_list/?aid=1988");
  await page.window.fetch("/api/story/view/", { method: "GET" });
  assert.equal(page.sent.fetch.length, 2, "tai story + GET van gui");
  const x = new page.window.XMLHttpRequest();
  x.open("POST", "/api/story/view/");
  x.send("");
  const y = new page.window.XMLHttpRequest();
  y.open("POST", "/api/commit/item/digg/");
  y.send("");
  assert.deepEqual(page.sent.xhr.map((r) => r.url), ["/api/commit/item/digg/"], "tha tim van gui");
  assert.deepEqual(blocked, ["tt-story", "tt-stats", "tt-story"]);
});

test("tiktok.js: nhan dien tac gia / ma video, trang ca nhan, ten file an toan, chon video dang phat", () => {
  const mod = { exports: {} };
  vm.runInNewContext(TT, { module: mod, Date, decodeURIComponent });
  const t = mod.exports;
  assert.deepEqual(plain(t.identify("/@nasa/video/7428123456789012345", [])), { author: "nasa", id: "7428123456789012345" });
  assert.deepEqual(plain(t.identify("/foryou", ["/explore", "https://www.tiktok.com/@a.b_c/video/123456789"])), { author: "a.b_c", id: "123456789" });
  assert.deepEqual(plain(t.identify("/@x/photo/7400000000000000000", [])), { author: "x", id: "7400000000000000000" });
  assert.deepEqual(plain(t.identify("/foryou", [])), { author: "", id: "" });
  assert.equal(t.profileHandle("/@nasa"), "nasa");
  assert.equal(t.profileHandle("/@nasa/"), "nasa");
  assert.equal(t.profileHandle("/@nasa/video/1"), "");
  assert.equal(t.profileHandle("/@%3Cscript%3E"), "", "ten la -> bo");
  assert.equal(t.profileHandle("/foryou"), "");
  assert.equal(t.fileName("nasa", "7428123456789012345"), "tiktok_@nasa_7428123456789012345.mp4");
  assert.equal(t.fileName("../../etc", "123456789"), "tiktok_123456789.mp4", "khong cho ky tu duong dan");
  assert.equal(t.fileName("", "", new Date(2026, 10, 28, 9, 5, 7)), "tiktok_20261128-090507.mp4");
  assert.equal(t.pickVideo([{ src: "https://v16-webapp-prime.tiktok.com/video/tos/a", paused: true, area: 900 }, { src: "https://v19-webapp-prime.tiktok.com/video/tos/b", paused: false, area: 100 }]), 1, "uu tien dang phat");
  assert.equal(t.pickVideo([{ src: "blob:https://www.tiktok.com/x", paused: false, area: 900 }, { src: "https://x.tiktok.com/v", paused: true, area: 50 }]), 1, "bo blob:");
  assert.equal(t.pickVideo([{ src: "https://x.tiktok.com/v", paused: false, area: 0 }]), -1, "khong hien tren man hinh");
  assert.equal(t.pickVideo([]), -1);
});

test("background.js: chi nhan yeu cau tu trang TikTok, chi tai tu ten mien TikTok, ten file trong thu muc TikTok/", async () => {
  const calls = [];
  let onMessage;
  const chrome = {
    runtime: { onMessage: { addListener: (f) => { onMessage = f; } }, lastError: undefined },
    downloads: { download: (opts, cb) => { calls.push(opts); cb(calls.length); }, onChanged: { addListener() {} } },
    tabs: { sendMessage() {} },
  };
  vm.runInNewContext(BG, { chrome });
  const ask = (msg, sender) => new Promise((resolve) => {
    const sync = onMessage(msg, sender, resolve);
    if (sync === false) setTimeout(() => resolve(undefined), 10);
  });
  const tab = { tab: { id: 7, url: "https://www.tiktok.com/@nasa/video/1" }, url: "https://www.tiktok.com/@nasa/video/1" };
  assert.deepEqual(plain(await ask({ type: "tt-download", url: "https://v16-webapp-prime.tiktok.com/video/tos/abc", filename: "../tiktok_@nasa_1.mp4" }, tab)), { ok: true });
  assert.equal(calls[0].filename, "TikTok/tiktok_@nasa_1.mp4");
  assert.equal(calls[0].saveAs, false);
  assert.deepEqual(plain(await ask({ type: "tt-download", url: "https://evil.com/x.mp4", filename: "a.mp4" }, tab)), { ok: false }, "ten mien la");
  assert.deepEqual(plain(await ask({ type: "tt-download", url: "https://v16-webapp-prime.tiktok.com/video/tos/abc", filename: "a.mp4" }, { tab: { id: 1, url: "https://evil.com/" }, url: "https://evil.com/" })), { ok: false }, "khong phai trang TikTok");
  assert.deepEqual(plain(await ask({ type: "tt-download", url: "http://v16-webapp-prime.tiktok.com/video/tos/abc" }, tab)), { ok: false }, "chi https");
  assert.equal(calls.length, 1);
});

test("hook trong trang: chan fetch / XHR / sendBeacon bao 'da xem', yeu cau khac di qua; nhan cau hinh tu popup", async () => {
  const page = fakePage(IG);
  const blocked = [];
  page.document.addEventListener("tdandanh:blocked", (e) => blocked.push(e.detail));

  const seen = new URLSearchParams({ fb_api_req_friendly_name: "PolarisStoriesV3SeenMutation" });
  const res = await page.window.fetch("/graphql/query", { method: "POST", body: seen });
  assert.equal(res.status, 200, "tra thanh cong gia -> trang khong bao loi / gui lai");
  assert.deepEqual(await res.json(), { data: {}, status: "ok" });
  assert.equal(page.sent.fetch.length, 0, "yeu cau bao da xem KHONG duoc gui");

  const real = await page.window.fetch("/graphql/query", { method: "POST", body: "fb_api_req_friendly_name=PolarisStoriesV3ReelPageGalleryQuery" });
  assert.deepEqual(await real.json(), { real: true });
  assert.equal(page.sent.fetch.length, 1, "tai story van gui binh thuong");

  // Request object (khong co init.body)
  await page.window.fetch(new Request("https://www.instagram.com/api/graphql", { method: "POST", body: "viewSeenAt=1" }));
  assert.equal(page.sent.fetch.length, 1);

  const x = new page.window.XMLHttpRequest();
  x.open("POST", "/api/v1/stories/reel/seen/");
  x.send("reelMediaId=1");
  const y = new page.window.XMLHttpRequest();
  y.open("POST", "/api/v1/feed/timeline/");
  y.send("a=1");
  assert.deepEqual(page.sent.xhr.map((r) => r.url), ["/api/v1/feed/timeline/"]);

  assert.equal(page.navigator.sendBeacon("/ajax/bz", "viewSeenAt=1"), true);
  assert.equal(page.sent.beacon.length, 0);
  assert.deepEqual(blocked, ["ig-story", "ig-story", "ig-story", "ig-story"]);

  // Tat trong popup -> bridge gui cau hinh -> khong chan nua
  page.document.dispatchEvent(new CustomEvent("tdandanh:config", { detail: JSON.stringify({ igStory: false, fbStory: true }) }));
  await page.window.fetch("/graphql/query", { method: "POST", body: seen });
  assert.equal(page.sent.fetch.length, 2, "tat cong tac -> gui binh thuong");
});

/** Giai nen zip (central directory) -> Map ten -> noi dung. */
function unzip(buf) {
  const b = Buffer.from(buf);
  const eocd = b.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert.ok(eocd > 0, "co EOCD");
  const n = b.readUInt16LE(eocd + 10);
  let p = b.readUInt32LE(eocd + 16);
  const files = new Map();
  for (let i = 0; i < n; i++) {
    assert.equal(b.readUInt32LE(p), 0x02014b50);
    const method = b.readUInt16LE(p + 10), crc = b.readUInt32LE(p + 16), csize = b.readUInt32LE(p + 20), size = b.readUInt32LE(p + 24);
    const nlen = b.readUInt16LE(p + 28), elen = b.readUInt16LE(p + 30), clen = b.readUInt16LE(p + 32), off = b.readUInt32LE(p + 42);
    const name = b.subarray(p + 46, p + 46 + nlen).toString("utf8");
    assert.equal(b.readUInt32LE(off), 0x04034b50);
    const start = off + 30 + b.readUInt16LE(off + 26) + b.readUInt16LE(off + 28);
    const raw = b.subarray(start, start + csize);
    const data = method === 8 ? inflateRawSync(raw) : raw;
    assert.equal(data.length, size, name);
    assert.equal(pack.crc32(data), crc, `crc ${name}`);
    files.set(name, data);
    p += 46 + nlen + elen + clen;
  }
  return files;
}

test("dong goi: zip hop le, manifest MV3 quyen toi thieu, du file, icon PNG, tat dinh", () => {
  const a = pack.buildExtension(process.cwd(), "https://example.vn/an-danh");
  const files = unzip(a.zip);
  const manifest = JSON.parse(files.get("manifest.json").toString("utf8"));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.homepage_url, "https://example.vn/an-danh", "trang huong dan = web dang chay");
  assert.deepEqual(manifest.permissions, ["storage", "downloads", "declarativeNetRequestWithHostAccess"], "luu cai dat + tai video TikTok (+ Referer)");
  assert.deepEqual(manifest.host_permissions, ["https://*.instagram.com/*", "https://*.facebook.com/*", "https://*.tiktok.com/*", "https://*.tiktokcdn.com/*", "https://*.tiktokcdn-us.com/*"]);
  const dnr = JSON.parse(files.get("rules.json").toString("utf8"));
  assert.deepEqual(dnr.map((r) => r.action.type), ["modifyHeaders", "modifyHeaders", "modifyHeaders"], "chi doi tieu de, khong chan / chuyen huong gi");
  assert.deepEqual(dnr[0].condition.requestDomains, ["tiktok.com"]);
  assert.deepEqual(dnr[0].condition.resourceTypes, ["other"], "Referer: chi yeu cau cua trinh tai xuong, khong dong vao trang");
  for (const r of dnr.slice(1)) {
    // CORS cho file media cua TikTok: chi khi trang www.tiktok.com yeu cau, chi tra dung nguon tiktok (khong "*")
    assert.deepEqual(r.condition.initiatorDomains, ["www.tiktok.com"]);
    assert.deepEqual(r.condition.resourceTypes, ["media", "xmlhttprequest"]);
    assert.deepEqual(r.action.responseHeaders.map((x) => [x.header, x.value]), [["Access-Control-Allow-Origin", "https://www.tiktok.com"], ["Access-Control-Allow-Credentials", "true"]]);
    assert.ok(!r.action.requestHeaders, "khong sua yeu cau gui di");
  }
  assert.ok(new RegExp(dnr[2].condition.regexFilter).test("https://v16-webapp-prime.us.tiktok.com/video/tos/x"));
  assert.ok(!new RegExp(dnr[2].condition.regexFilter).test("https://www.tiktok.com/api/item_list/"), "khong dong vao API cua trang");
  assert.ok(!new RegExp(dnr[2].condition.regexFilter).test("https://v16.tiktok.com.evil.net/x"));
  const tt = manifest.content_scripts.find((c) => c.js.includes("tiktok.js"));
  assert.deepEqual(tt.js, ["tt-core.js", "tiktok.js"], "tt-core nap truoc");
  assert.ok(!JSON.stringify(manifest).includes("<all_urls>") && !/cookies|webRequest|scripting|tabs/.test(manifest.permissions.join()), "khong xin quyen rong");
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  assert.equal(a.version, manifest.version);
  // moi file manifest tham chieu deu co trong zip; file nam o goc zip (giai nen ra 1 thu muc, khong long nhau)
  const refs = [
    ...manifest.content_scripts.flatMap((c) => c.js),
    manifest.action.default_popup,
    ...Object.values(manifest.icons),
    ...Object.values(manifest.action.default_icon),
    manifest.background.service_worker,
    ...manifest.declarative_net_request.rule_resources.map((r) => r.path),
  ];
  assert.ok(manifest.description.length <= 132, "mo ta toi da 132 ky tu");
  for (const f of refs) assert.ok(files.has(f), `thieu ${f}`);
  assert.ok(files.has("HUONG-DAN.txt"));
  assert.ok([...files.keys()].every((f) => !f.includes("..") && !f.startsWith("/")));
  const hook = manifest.content_scripts.find((c) => c.js.includes("hook.js"));
  assert.equal(hook.world, "MAIN");
  assert.equal(hook.run_at, "document_start", "cai hook truoc khi trang chay");
  for (const s of pack.ICON_SIZES) {
    const icon = files.get(`icons/${s}.png`);
    assert.deepEqual([...icon.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    assert.equal(icon.readUInt32BE(16), s);
  }
  // popup chi nap file noi bo (CSP mac dinh cua MV3 cam script ngoai)
  const popup = files.get("popup.html").toString("utf8");
  assert.ok(!/<script[^>]*src="https?:/.test(popup) && !/<script>(?!<)/.test(popup), "khong script ngoai / inline");
  assert.ok(popup.indexOf('src="tt-core.js"') < popup.indexOf('src="popup.js"'), "popup nap tt-core truoc");
  // tien ich khong goi mang ra ngoai: dia chi duy nhat duoc phep la cua chinh TikTok (link video / doi chieu tab)
  for (const f of ["hook.js", "bridge.js", "popup.js", "tiktok.js", "tt-core.js", "background.js"]) {
    const urls = files.get(f).toString("utf8").match(/https?:\/\/[^\s"'`)]*/g) || [];
    for (const u of urls) assert.match(u, /^https:\/\/(?:www\.tiktok\.com\/.*)?$/, `${f}: dia chi la ${u}`);
  }
  const b = pack.buildExtension(process.cwd(), "https://example.vn/an-danh");
  assert.deepEqual(Buffer.from(a.zip), Buffer.from(b.zip), "cung ma nguon -> cung file");
});

test("zip / crc32: gia tri chuan", () => {
  assert.equal(pack.crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  const files = unzip(pack.zip([{ name: "tiếng việt.txt", data: new TextEncoder().encode("xin chào ".repeat(50)) }, { name: "rong.txt", data: new Uint8Array(0) }]));
  assert.equal(files.get("tiếng việt.txt").toString("utf8"), "xin chào ".repeat(50));
  assert.equal(files.get("rong.txt").length, 0);
});

// ------------------------------------------------------------------ v1.2: bo cong cu TikTok (tt-core.js + hook + background)

const RAW_ITEM = {
  id: "7428123456789012345", desc: "Mẹo nấu ăn #food #nauan", createTime: 1764300000,
  author: { uniqueId: "bep.nha", nickname: "Bếp Nhà" },
  video: {
    duration: 31, width: 576, height: 1024, codecType: "h264", cover: "https://p16-sign.tiktokcdn.com/c.jpeg",
    playAddr: "https://v16-webapp-prime.tiktok.com/video/tos/play?x=1",
    bitrateInfo: [
      { Bitrate: 600000, CodecType: "h264", PlayAddr: { UrlList: ["https://v16-webapp-prime.tiktok.com/video/tos/low"], Width: 576, Height: 1024, DataSize: 2300000 } },
      { Bitrate: 1200000, CodecType: "h265_hvc1", PlayAddr: { UrlList: ["https://v16-webapp-prime.tiktok.com/video/tos/high", "javascript:alert(1)"], Width: 1080, Height: 1920, DataSize: 4600000 } },
    ],
    subtitleInfos: [{ Url: "https://v16-webapp.tiktok.com/sub.vtt", LanguageCodeName: "vie-VN", Format: "webvtt" }],
  },
  music: { playUrl: "https://sf16-ies-music.tiktokcdn.com/m.mp3", title: "nhạc nền", authorName: "Bếp Nhà" },
  stats: { playCount: 10000, diggCount: 800, commentCount: 100, shareCount: 100, collectCount: 50 },
  statsV2: { playCount: "12000" },
  textExtra: [{ hashtagName: "food" }, { hashtagName: "nauan" }],
};

test("tt-core: rut gon video tu phan hoi TikTok (bitrate cao nhat, chi https, so lieu lon nhat cua stats/statsV2)", () => {
  const it = core.compactItem(RAW_ITEM);
  assert.equal(it.author, "bep.nha");
  assert.deepEqual(it.video.slice(0, 2), ["https://v16-webapp-prime.tiktok.com/video/tos/high", "https://v16-webapp-prime.tiktok.com/video/tos/low"], "bitrate cao truoc");
  assert.ok(it.video.every((u) => u.startsWith("https://")), "bo javascript:");
  assert.equal(it.width, 1080);
  assert.equal(it.codec, "h265_hvc1");
  assert.equal(it.size, 4600000);
  assert.equal(it.stats.plays, 12000);
  assert.deepEqual(it.hashtags, ["food", "nauan"]);
  assert.equal(it.subtitles[0].lang, "vie-VN");
  assert.equal(it.music, "https://sf16-ies-music.tiktokcdn.com/m.mp3");
  assert.equal(core.compactItem({ id: "abc", video: {} }), null);
  assert.equal(core.compactItem({ id: "7428123456789012345" }), null, "khong co video / anh");
  // tim trong cau truc long nhau, khong trung
  const found = core.extractItems({ itemList: [RAW_ITEM, RAW_ITEM], extra: { itemInfo: { itemStruct: { ...RAW_ITEM, id: "7428123456789012346" } } } });
  assert.deepEqual(found.map((x) => x.id), ["7428123456789012345", "7428123456789012346"]);
  const html = `<html><script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">${JSON.stringify({ __DEFAULT_SCOPE__: { "webapp.video-detail": { itemInfo: { itemStruct: RAW_ITEM } } } })}</script>`;
  assert.equal(core.parseRehydration(html).length, 1);
  assert.deepEqual(plain(core.parseRehydration("<script id=\"__UNIVERSAL_DATA_FOR_REHYDRATION__\">{hong</script>")), []);
  assert.equal(core.videoLink(it), "https://www.tiktok.com/@bep.nha/video/7428123456789012345");
  assert.equal(core.tiktokLink("xem nè https://vt.tiktok.com/ZS123abc/ hay lắm"), "https://vt.tiktok.com/ZS123abc/");
  assert.equal(core.tiktokLink("https://tiktok.com.evil.net/x"), "");
  assert.ok(core.sameMedia("https://a.tiktok.com/video/tos/abc/def?sig=1", "https://b.tiktok.com/video/tos/abc/def?sig=2"));
  assert.ok(!core.sameMedia("https://a.tiktok.com/video/tos/abc", "https://a.tiktok.com/video/tos/xyz"));
  assert.ok(!core.sameMedia("blob:x", "blob:x"));
});

test("tt-core: so lieu kenh, CSV chong cong thuc Excel, phu de VTT -> SRT", () => {
  const mk = (id, plays, t, tags = []) => ({ ...core.compactItem({ ...RAW_ITEM, id, createTime: t, textExtra: tags.map((h) => ({ hashtagName: h })), stats: { playCount: plays, diggCount: plays / 10, commentCount: 0, shareCount: 0 }, statsV2: {} }) });
  const list = [mk("1000001", 1000, 1764300000, ["a"]), mk("1000002", 2000, 1764386400, ["a", "b"]), mk("1000003", 30000, 1764472800)];
  const a = core.analytics(list, new Date(0));
  assert.equal(a.count, 3);
  assert.equal(a.medianPlays, 2000);
  assert.equal(a.totalPlays, 33000);
  assert.deepEqual(a.viral.map((x) => x.id), ["1000003"], ">= 3x trung vi");
  assert.deepEqual(plain(a.topHashtags[0]), { tag: "a", count: 2 });
  assert.ok(Math.abs(a.avgER - 10) < 1e-9);
  assert.equal(core.median([]), 0);

  const evil = { ...list[0], desc: "=HYPERLINK(\"http://x\")", musicTitle: "a,b" };
  const csv = core.toCSV([evil]);
  assert.ok(csv.startsWith("\ufeffid,link,"), "BOM cho Excel");
  assert.ok(csv.includes("\"'=HYPERLINK(\"\"http://x\"\")\""), "chan cong thuc + escape dau ngoac kep");
  assert.ok(csv.includes(",\"a,b\""));

  const vtt = "WEBVTT\n\nNOTE ghi chu\n\n1\n00:00:01.000 --> 00:00:02.500 align:start\n<c>Xin</c> chào\n\n00:01:02.05 --> 00:01:03.000\ndòng 2\n";
  assert.equal(core.vttToSrt(vtt), "1\n00:00:01,000 --> 00:00:02,500\nXin chào\n\n2\n00:01:02,050 --> 00:01:03,000\ndòng 2\n");
  assert.equal(core.vttToSrt("rác"), "");
});

test("tt-core: loc tu khoa khong dau, bo can bang, thoi gian xem, lich su, cai dat, ten file", () => {
  const kw = core.parseKeywords("Giảm Cân, cá độ\n x ,giam can");
  assert.deepEqual(plain(kw), ["giam can", "ca do"], "bo dau, bo trung, bo tu qua ngan");
  assert.equal(core.matchKeyword("Bí quyết GIẢM CÂN thần tốc", kw), "giam can");
  assert.equal(core.matchKeyword("Đi chơi", kw), "");
  assert.equal(core.matchKeyword("bất kỳ", []), "");

  assert.equal(core.BANDS.length, 10);
  assert.ok(Object.keys(core.PRESETS).length >= 16);
  for (const k of Object.keys(core.PRESETS)) assert.equal(core.PRESETS[k].g.length, 10, k);
  assert.deepEqual(plain(core.eqGains("custom", [50, -50, "x", 3])), [12, -12, 0, 3, 0, 0, 0, 0, 0, 0], "gioi han +-12 dB");
  assert.deepEqual(plain(core.eqGains("khong-co")), plain(core.PRESETS.flat.g));
  assert.equal(core.preamp([0, 10, 2]), -6);
  assert.equal(core.preamp([-3, -1]), 0);

  const d = new Date(2026, 10, 28, 10);
  let w = core.addWatch({}, 30, d);
  w = core.addWatch(w, 45.4, d);
  assert.deepEqual(plain(w), { "2026-11-28": 75 });
  const old = {};
  for (let i = 1; i <= 40; i++) old[core.dayKey(new Date(2026, 9, i))] = 1;
  assert.equal(Object.keys(core.addWatch(old, 1, d, 30)).length, 30, "giu 30 ngay");
  assert.equal(core.fmtDuration(42), "42 giây");
  assert.equal(core.fmtDuration(3900), "1 giờ 5 phút");
  assert.equal(core.fmtCount(1234), "1.234");
  assert.equal(core.fmtCount(1250000), "1,3 Tr");
  let h = [];
  for (let i = 0; i < 205; i++) h = core.pushHistory(h, { id: String(1000000 + i) });
  h = core.pushHistory(h, { id: "1000100" });
  assert.equal(h.length, 200);
  assert.equal(h[0].id, "1000100");
  assert.equal(h.filter((x) => x.id === "1000100").length, 1, "khong trung");
  assert.equal(core.pushHistory(h, { id: "../x" }), h);

  const s = core.normSettings({ speed: 9, eq: "<script>", boost: "999", kwVideo: 5, limitMin: -3, eqCustom: [99] });
  assert.equal(s.speed, 4);
  assert.equal(s.eq, "flat");
  assert.equal(s.boost, 200);
  assert.equal(s.kwVideo, "");
  assert.equal(s.limitMin, 0);
  assert.equal(s.eqCustom[0], 12);
  assert.equal(s.limiter, true, "mac dinh bat chong vo tieng");
  assert.deepEqual(plain(core.normSettings(null)), plain(core.DEFAULT_TT));
  assert.equal(core.assetName("bep.nha", "7428123456789012345", "mp3", "nhac"), "tiktok_@bep.nha_7428123456789012345_nhac.mp3");
  assert.equal(core.assetName("../..", "x", "exe"), "tiktok_video.bin", "khong ky tu duong dan / duoi la");
});

test("tiktok.js: chon video hien tai (ke ca blob:), ma video tu duong dan", () => {
  const mod = { exports: {} };
  vm.runInNewContext(TT, { module: mod });
  const t = mod.exports;
  assert.equal(t.currentIndex([{ src: "blob:x", paused: false, area: 100 }, { src: "https://a", paused: true, area: 900 }]), 0);
  assert.equal(t.currentIndex([{ src: "", paused: false, area: 0 }]), -1);
  assert.equal(t.pageVideoId("/@a/video/7428123456789012345"), "7428123456789012345");
  assert.equal(t.pageVideoId("/@a/photo/7428123456789012345?lang=vi"), "7428123456789012345");
  assert.equal(t.pageVideoId("/@a"), "");
});

test("hook tren TikTok: chuyen phan hoi danh sach video sang tiktok.js (chi doc, khong sua), API khac / trang khac khong", async () => {
  const body = JSON.stringify({ itemList: [RAW_ITEM] });
  const page = fakePage(TK, body);
  const got = [];
  page.document.addEventListener("tdandanh:items", (e) => got.push(e.detail));
  const r = await page.window.fetch("/api/post/item_list/?aid=1988&secUid=x");
  assert.equal(await r.text(), body, "trang van nhan nguyen phan hoi");
  await page.window.fetch("/api/comment/list/?aid=1988");
  await new Promise((ok) => setTimeout(ok, 20));
  assert.equal(got.length, 1);
  assert.equal(core.extractItems(JSON.parse(got[0]))[0].id, RAW_ITEM.id);
  const { wantItems } = rules();
  for (const u of ["/api/item/detail/?itemId=1", "/api/recommend/item_list/?a=1", "/api/search/general/full/?q=a", "https://www.tiktok.com/api/related/item_list/"]) assert.ok(wantItems(TK, u), u);
  for (const u of ["/api/comment/list/", "/api/user/detail/", "https://evil.com/api/item_list/"]) assert.ok(!wantItems(TK, u), u);
  assert.ok(!wantItems(IG, "/api/item_list/"), "chi TikTok");
  const ig = fakePage(IG, body);
  const none = [];
  ig.document.addEventListener("tdandanh:items", (e) => none.push(e));
  await ig.window.fetch("/api/item_list/");
  await new Promise((ok) => setTimeout(ok, 20));
  assert.equal(none.length, 0);
});

test("background.js v1.2: doc phu de chi tu TikTok, ten file nhac / anh, bao TikTok khi tab khac phat tieng", async () => {
  let onMessage, onUpdated;
  const calls = [], sent = [], fetched = [];
  let audible = [];
  const chrome = {
    runtime: { onMessage: { addListener: (f) => { onMessage = f; } }, lastError: undefined },
    downloads: { download: (opts, cb) => { calls.push(opts); cb(calls.length); }, onChanged: { addListener() {} } },
    tabs: {
      sendMessage: (id, msg) => sent.push([id, msg]),
      onUpdated: { addListener: (f) => { onUpdated = f; } },
      onRemoved: { addListener() {} },
      query: (q, cb) => cb(q.audible ? audible : [{ id: 7, url: "https://www.tiktok.com/foryou" }]),
    },
  };
  const fetch = async (url) => { fetched.push(url); return new Response("WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nhi"); };
  vm.runInNewContext(BG, { chrome, fetch, AbortController, setTimeout, clearTimeout });
  const ask = (msg, sender) => new Promise((resolve) => {
    const sync = onMessage(msg, sender, resolve);
    if (sync === false) setTimeout(() => resolve(undefined), 10);
  });
  const tab = { tab: { id: 7, url: "https://www.tiktok.com/@a/video/1" }, url: "https://www.tiktok.com/@a/video/1" };
  const ok = await ask({ type: "tt-fetch-text", url: "https://v16-webapp.tiktok.com/sub.vtt" }, tab);
  assert.equal(ok.ok, true);
  assert.match(ok.text, /-->/);
  assert.deepEqual(plain(await ask({ type: "tt-fetch-text", url: "https://evil.com/a.vtt" }, tab)), { ok: false });
  assert.deepEqual(plain(await ask({ type: "tt-fetch-text", url: "https://v16-webapp.tiktok.com/sub.vtt" }, { tab: { id: 1, url: "https://evil.com/" }, url: "https://evil.com/" })), { ok: false });
  assert.equal(fetched.length, 1);
  await ask({ type: "tt-download", url: "https://sf16-ies-music.tiktokcdn.com/m.mp3", filename: "tiktok_@a_1_nhac.mp3" }, tab);
  await ask({ type: "tt-download", url: "https://p16-sign.tiktokcdn.com/a.webp", filename: "x.exe" }, tab);
  assert.deepEqual(calls.map((c) => c.filename), ["TikTok/tiktok_@a_1_nhac.mp3", "TikTok/x.exe.mp4"], "chi duoi media an toan");

  audible = [{ id: 3 }]; // tab khac (khong thay dia chi) dang phat tieng
  onUpdated(3, { audible: true });
  audible = [{ id: 7, url: "https://www.tiktok.com/foryou" }]; // chi TikTok phat
  onUpdated(3, { audible: false });
  onUpdated(3, { title: "x" }); // khong lien quan
  assert.deepEqual(plain(sent), [[7, { type: "tt-other-audio", playing: true }], [7, { type: "tt-other-audio", playing: false }]]);
});
