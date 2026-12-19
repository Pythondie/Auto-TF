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
  vm.runInNewContext(HOOK, { module: mod, URL, URLSearchParams, FormData, TextDecoder, ArrayBuffer });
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
  class XMLHttpRequest extends EventTarget {
    open(method, url) { this.method = method; this.url = url; }
    send(body) { sent.xhr.push({ url: this.url, body }); }
  }
  const window = {
    fetch: async (input, init) => { sent.fetch.push({ input, init }); return new Response(reply); },
    XMLHttpRequest,
  };
  const navigator = { sendBeacon: (url, data) => { sent.beacon.push({ url, data }); return true; } };
  const ctx = { window, document, navigator, location: { hostname }, CustomEvent, Event, Response, Request, URLSearchParams, FormData, TextDecoder, ArrayBuffer, WeakMap, JSON, Promise, setTimeout };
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
  assert.deepEqual(manifest.permissions, ["storage", "downloads", "declarativeNetRequest", "declarativeNetRequestWithHostAccess"], "luu cai dat + tai video TikTok (+ Referer) + chan Zalo khong can quyen doc trang");
  assert.deepEqual(manifest.host_permissions, ["https://*.instagram.com/*", "https://*.facebook.com/*", "https://*.messenger.com/*", "https://*.tiktok.com/*", "https://*.tiktokcdn.com/*", "https://*.tiktokcdn-us.com/*", "https://*.tiktokv.com/*"]);
  // bo chan theo doi: TAT mac dinh, chi "block", chi yeu cau do chinh trang mang xa hoi gui
  const tr = manifest.declarative_net_request.rule_resources.find((r) => r.id === "trackers");
  assert.equal(tr.enabled, false, "chan theo doi tat mac dinh (bat trong popup)");
  const trackers = JSON.parse(files.get("trackers.json").toString("utf8"));
  assert.ok(trackers.length >= 4);
  for (const r of trackers) {
    assert.equal(r.action.type, "block");
    assert.ok(r.condition.initiatorDomains.every((d) => /(?:^|\.)(?:tiktok|instagram|facebook|messenger)\.com$/.test(d)), "chi khi trang MXH gui");
    assert.ok(!r.condition.resourceTypes.includes("main_frame") && !r.condition.resourceTypes.includes("sub_frame"), "khong chan trang");
  }
  assert.ok(new RegExp(trackers[0].condition.regexFilter).test("https://mcs-va.tiktokv.com/v1/list"));
  assert.ok(!new RegExp(trackers[0].condition.regexFilter).test("https://api16-normal-c.tiktokv.com/aweme/v1/feed/"), "khong chan API that");
  assert.deepEqual(manifest.commands["toggle-anon"].suggested_key, { default: "Alt+Shift+A" });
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

  assert.equal(core.dayKey(new Date(2026, 10, 8, 10)), "2026-11-08");
  assert.equal(core.addWatch, undefined, "khong dem thoi gian xem");
  assert.equal(core.pushHistory, undefined, "khong ghi lich su xem");
  assert.equal(core.fmtDuration(42), "42 giây");
  assert.equal(core.fmtDuration(3900), "1 giờ 5 phút");
  assert.equal(core.fmtCount(1234), "1.234");
  assert.equal(core.fmtCount(1250000), "1,3 Tr");
  const s = core.normSettings({ speed: 9, eq: "<script>", boost: "999", kwVideo: 5, timer: true, limitMin: 30, eqCustom: [99] });
  assert.equal(s.speed, 4);
  assert.equal(s.eq, "flat");
  assert.equal(s.boost, 200);
  assert.equal(s.kwVideo, "");
  assert.equal("timer" in s || "limitMin" in s, false, "bo cai dat dem thoi gian cu");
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

// ------------------------------------------------------------------ v1.3: tin nhan (Beta), hoi lai khi tha cam xuc story, link sach, tam tat

/** Khung gateway Messenger that: 16 byte dau nhi phan (co "{}" gia) + JSON 3 lop long nhau. */
function lsFrame(tasks, single = false) {
  const inner = single ? tasks[0] : { epoch_id: 7, tasks, version_id: "1" };
  const json = JSON.stringify({ app_id: "2220391788200892", payload: JSON.stringify(inner), request_id: 9, type: single ? 4 : 3 });
  return new Uint8Array([0x0f, 0x70, 0x00, 0x02, 0x00, 0x00, 0x7b, 0x7d, 0x0d, 0x70, 0x00, 0x2c, 0x02, 0x00, 0x00, 0x80, ...new TextEncoder().encode(json)]);
}
const task = (label, payload) => ({ label, payload: JSON.stringify(payload), queue_name: "1", task_id: 1 });
const MS = "www.messenger.com";

test("tin nhan: chi chan khung CHI chua bao da xem (21 / 72 / 235 / watermark), khung lan -> leak, khung khac di qua", () => {
  const { wsVerdict, frameJson, siteOf } = rules();
  const txt = (u8) => new TextDecoder().decode(u8);
  const on = { fbDm: true, igDm: true };
  assert.equal(siteOf(MS), "facebook");
  assert.equal(plain(frameJson(txt(lsFrame([task("72", { thread_key: 1 })])))).type, 3, "bo qua {} gia trong phan dau");
  assert.equal(wsVerdict(MS, txt(lsFrame([task("72", { thread_key: 1 }), task("72", { thread_key: 1 })])), on), "drop");
  assert.equal(wsVerdict(MS, txt(lsFrame([task("235", { thread_key: 1 })])), on), "drop");
  assert.equal(wsVerdict(MS, txt(lsFrame([task("21", { thread_id: 1, last_read_watermark_ts: 1788633948478, sync_group: 1 })], true)), on), "drop", "21 o dang 1 tac vu");
  assert.equal(wsVerdict(MS, txt(lsFrame([task("3", { thread_key: 1, is_typing: 1, is_group_thread: 0 })], true)), on), "drop", "dang nhap");
  assert.equal(wsVerdict(MS, txt(lsFrame([task("72", { thread_key: 1 }), task("46", { thread_id: 1, text: "chao" })])), on), "leak", "lan tin nhan -> khong chan");
  assert.equal(wsVerdict(MS, txt(lsFrame([task("46", { thread_id: 1, text: "72 235 last_read" })])), on), null, "gui tin nhan di qua");
  assert.equal(wsVerdict(MS, txt(lsFrame([task("145", { cursor: "x" })])), on), null);
  assert.equal(wsVerdict(MS, txt(lsFrame([task("3", { thread_key: 1, is_typing: 0 })], true)), on), null, "ngung nhap khong chan");
  assert.equal(wsVerdict(MS, txt(lsFrame([task("72", { thread_key: 1 })])), { fbDm: false }), null, "tat cong tac");
  // Instagram: chua co so do -> KHONG dung so 72 / 235 cua Messenger, chi theo truong watermark
  assert.equal(wsVerdict("www.instagram.com", txt(lsFrame([task("72", { thread_key: 1 })])), on), null);
  assert.equal(wsVerdict("www.instagram.com", txt(lsFrame([task("9", { last_read_watermark_ts: 1 })])), on), "drop");
  assert.equal(wsVerdict(TK, txt(lsFrame([task("72", { thread_key: 1 })])), on), null);
  assert.equal(wsVerdict(MS, "\u0000\u0002rac{", on), null);
  // HTTP cu
  const { match } = rules();
  assert.equal(match(IG, "/api/v1/direct_v2/threads/340282366841710300949128/items/3011/seen/", "", { igDm: true }), "ig-msg");
  assert.equal(match(IG, "/api/v1/direct_v2/threads/340282366841710300949128/items/3011/seen/", "", {}), null, "mac dinh tat (Beta)");
  assert.equal(match(FB, "/ajax/mercury/change_read_status.php", "ids[1]=true", { fbDm: true }), "fb-msg");
  assert.equal(match(FB, "/api/graphql/", "fb_api_req_friendly_name=MessengerMarkThreadAsReadMutation", { fbDm: true }), "fb-msg");
});

test("hook: WebSocket.send chan khung bao da xem khi bat, gui binh thuong khi tat / khung khac", () => {
  const sent = [];
  class WebSocket { send(d) { sent.push(d); } }
  const document = new EventTarget();
  const events = [];
  document.addEventListener("tdandanh:blocked", (e) => events.push(e.detail));
  document.addEventListener("tdandanh:leak", (e) => events.push("leak:" + e.detail)); // da bo: khung lan -> gui am tham
  const window = { fetch: async () => new Response("{}"), WebSocket };
  vm.runInNewContext(HOOK, { window, document, navigator: {}, location: { hostname: MS }, CustomEvent, Response, Request, URLSearchParams, FormData, TextDecoder, ArrayBuffer, WeakMap, JSON, Promise, WebSocket });
  const ws = new WebSocket();
  const read = lsFrame([task("72", { thread_key: 1 })]);
  ws.send(read);
  assert.equal(sent.length, 0, "v1.6: tin nhan BAT san -> khung bao da xem bi giu ngay tu dau");
  document.dispatchEvent(new CustomEvent("tdandanh:config", { detail: JSON.stringify({ fbDm: false }) }));
  ws.send(read);
  assert.equal(sent.length, 1, "tat cong tac -> gui");
  sent.length = 0;
  events.length = 0;
  document.dispatchEvent(new CustomEvent("tdandanh:config", { detail: JSON.stringify({ fbDm: true }) }));
  ws.send(read);
  ws.send(read.buffer);
  ws.send(lsFrame([task("46", { text: "hi" })]));
  ws.send(lsFrame([task("72", { thread_key: 1 }), task("46", { text: "hi" })]));
  ws.send("ping");
  assert.equal(sent.length, 3, "2 khung bao da xem bi giu lai");
  assert.deepEqual(events, ["fb-msg", "fb-msg"], "khung lan: gui di, khong phat su kien canh bao");
});

test("hoi lai truoc khi tha cam xuc / tra loi story; huy -> khong gui; dong y -> gui va 30 giay khong hoi lai", async () => {
  const { reactGuard } = rules();
  assert.equal(reactGuard(IG, "/api/graphql", "fb_api_req_friendly_name=PolarisStoriesV3LikeMutation"), "ig-react");
  assert.equal(reactGuard(IG, "/api/v1/direct_v2/threads/broadcast/reel_react/", "x=1"), "ig-react");
  assert.equal(reactGuard(FB, "/api/graphql/", "fb_api_req_friendly_name=useStoriesSendReplyMutation"), "fb-react");
  assert.equal(reactGuard(FB, "/api/graphql/", "fb_api_req_friendly_name=StoriesLwrMutation"), "fb-react");
  assert.equal(reactGuard(FB, "/api/graphql/", "fb_api_req_friendly_name=storiesUpdateSeenStateMutation"), null, "bao da xem do quy tac khac lo");
  assert.equal(reactGuard(FB, "/api/graphql/", "fb_api_req_friendly_name=StoriesLikersQuery"), null, "chi mutation");
  assert.equal(reactGuard(FB, "/api/graphql/", "fb_api_req_friendly_name=StoriesComposerCreateMutation"), null, "dang story cua minh");
  assert.equal(reactGuard(TK, "/api/commit/item/digg/", "x"), null);
  assert.equal(reactGuard(IG, "/api/graphql", "PolarisStoriesV3LikeMutation", { guardReact: false }), null);

  const answers = [false, true];
  const asked = [];
  const sent = [];
  const document = new EventTarget();
  const window = {
    fetch: async (u) => { sent.push(u); return new Response("{}"); },
    confirm: (m) => { asked.push(m); return answers.shift(); },
  };
  vm.runInNewContext(HOOK, { window, document, navigator: {}, location: { hostname: IG }, CustomEvent, Response, Request, URLSearchParams, FormData, TextDecoder, ArrayBuffer, WeakMap, JSON, Promise });
  const like = { method: "POST", body: "fb_api_req_friendly_name=PolarisStoriesV3LikeMutation" };
  const r1 = await window.fetch("/api/graphql", like);
  assert.equal(r1.status, 200, "huy -> tra thanh cong gia, trang khong bao loi");
  assert.equal(sent.length, 0);
  await window.fetch("/api/graphql", like);
  await window.fetch("/api/graphql", like);
  assert.equal(sent.length, 2, "dong y -> gui; lan sau trong 30 giay khong hoi");
  assert.equal(asked.length, 2);
  assert.match(asked[0], /THẤY TÊN/);
});

test("link sach: mo thang link ngoai, bo ma theo doi, khong dung tham so can thiet / chu khac", () => {
  const { cleanUrl, cleanCopied } = rules();
  assert.equal(cleanUrl("https://l.facebook.com/l.php?u=https%3A%2F%2Fvnexpress.net%2Fa.html%3Ffbclid%3DIwAR1&h=AT0x&s=1"), "https://vnexpress.net/a.html");
  assert.equal(cleanUrl("https://l.instagram.com/?u=https%3A%2F%2Fshopee.vn%2Fp%3Futm_source%3Dig%26id%3D5&e=AT1"), "https://shopee.vn/p?id=5");
  assert.equal(cleanUrl("https://l.facebook.com/l.php?u=javascript%3Aalert(1)"), "https://l.facebook.com/l.php?u=javascript%3Aalert(1)", "khong mo javascript:");
  assert.equal(cleanUrl("https://www.tiktok.com/@a/video/7428123456789012345?_t=8qWx&_r=1&is_from_webapp=1&sender_device=pc&lang=vi"), "https://www.tiktok.com/@a/video/7428123456789012345?lang=vi");
  assert.equal(cleanUrl("https://www.instagram.com/reel/Cx1abc/?igsh=MWQ1ZGUxMzBkMA=="), "https://www.instagram.com/reel/Cx1abc/");
  assert.equal(cleanUrl("https://www.facebook.com/permalink.php?story_fbid=12&id=34&__cft__[0]=AZW&__tn__=%2CO%2CP-R#c"), "https://www.facebook.com/permalink.php?story_fbid=12&id=34#c");
  assert.equal(cleanUrl("https://www.youtube.com/watch?v=abc&si=xyz"), "https://www.youtube.com/watch?v=abc&si=xyz", "site ngoai: chi bo fbclid / igsh / utm");
  assert.equal(cleanUrl("https://example.com/?ref=a&fbclid=1"), "https://example.com/?ref=a");
  assert.equal(cleanUrl("khong phai link"), "khong phai link");
  assert.equal(cleanCopied("https://vt.tiktok.com/ZS1/?_t=1&_r=1"), "https://vt.tiktok.com/ZS1/");
  assert.equal(cleanCopied("xem nè https://www.tiktok.com/@a?_t=1"), "xem nè https://www.tiktok.com/@a?_t=1", "chu ban tu chep giu nguyen");
  assert.equal(cleanCopied("https://example.com/?_t=1"), "https://example.com/?_t=1");
});

test("bridge: tam tat -> gui tat ca cong tac an danh = tat (cong cu TikTok giu nguyen); bat lai -> nhu cu", () => {
  const BR = readFileSync(new URL("../extension/an-danh/bridge.js", import.meta.url), "utf8");
  const document = new EventTarget();
  const got = [];
  document.addEventListener("tdandanh:config", (e) => got.push(JSON.parse(e.detail)));
  let onChanged;
  const store = { paused: true, ttBgPlay: true, fbDm: true };
  const chrome = {
    storage: {
      sync: { get: (d, cb) => cb({ ...d, ...store }) },
      local: { get() {}, set() {} },
      onChanged: { addListener: (f) => { onChanged = f; } },
    },
  };
  vm.runInNewContext(BR, { document, chrome, CustomEvent, requestAnimationFrame: () => {}, setTimeout, Date });
  const a = got.at(-1);
  assert.equal(a.igStory, false);
  assert.equal(a.fbDm, false);
  assert.equal(a.cleanLinks, false);
  assert.equal(a.ttBgPlay, true, "phat nen khong lien quan an danh");
  onChanged({ paused: { newValue: false } }, "sync");
  const b = got.at(-1);
  assert.equal(b.igStory, true);
  assert.equal(b.fbDm, true);
  assert.equal(b.igDm, true, "v1.6: tin nhan IG bat mac dinh");
  assert.equal(b.dmShield, true);
});

test("background: phim tat Alt+Shift+A dao tam tat, bieu tuong hien TAT, bo chan theo doi theo cong tac (tat khi tam tat)", () => {
  const sync = { paused: false, blockTrackers: true };
  let onCommand, onChanged;
  const badge = [], rulesets = [];
  const chrome = {
    runtime: { onMessage: { addListener() {} }, onStartup: { addListener() {} }, onInstalled: { addListener() {} }, lastError: undefined },
    downloads: { onChanged: { addListener() {} } },
    tabs: { onUpdated: { addListener() {} }, onRemoved: { addListener() {} } },
    action: { setBadgeText: (o) => badge.push(o.text), setBadgeBackgroundColor() {} },
    declarativeNetRequest: { updateEnabledRulesets: (o, cb) => { rulesets.push(o); cb && cb(); } },
    commands: { onCommand: { addListener: (f) => { onCommand = f; } } },
    storage: {
      sync: {
        get: (d, cb) => cb({ ...d, ...sync }),
        set: (o) => { const ch = {}; for (const k in o) { ch[k] = { newValue: o[k] }; sync[k] = o[k]; } onChanged(ch, "sync"); },
      },
      onChanged: { addListener: (f) => { onChanged = f; } },
    },
  };
  vm.runInNewContext(BG, { chrome });
  onCommand("toggle-anon");
  assert.equal(sync.paused, true);
  assert.equal(badge.at(-1), "TẮT");
  assert.deepEqual(plain(rulesets.at(-1)), { disableRulesetIds: ["trackers"] }, "tam tat -> tat ca chan theo doi");
  onCommand("toggle-anon");
  assert.equal(badge.at(-1), "");
  assert.deepEqual(plain(rulesets.at(-1)), { enableRulesetIds: ["trackers"] });
  onCommand("khac");
  assert.equal(sync.paused, false);
});

test("popup v1.3.1: moi cong tac co o tuong ung; nut Tai video / Cong cu trong popup; phim tat Alt+Shift+T", () => {
  const html = readFileSync(new URL("../extension/an-danh/popup.html", import.meta.url), "utf8");
  const js = readFileSync(new URL("../extension/an-danh/popup.js", import.meta.url), "utf8");
  const defaults = /var DEFAULTS = \{([\s\S]*?)\};/.exec(js)[1];
  const keys = [...defaults.matchAll(/(\w+):\s*(?:true|false)/g)].map((m) => m[1]);
  assert.ok(keys.includes("ttButtons"));
  for (const k of keys) assert.match(html, new RegExp(`id="${k}"`), `thieu o ${k}`);
  for (const id of ["tt", "ttDl", "ttTools", "ttAnon", "anonOn"]) assert.match(html, new RegExp(`id="${id}"`));
  assert.match(js, /ttButtons: false/, "nut noi tren trang tat mac dinh");
  const m = JSON.parse(readFileSync(new URL("../extension/an-danh/manifest.json", import.meta.url), "utf8"));
  assert.deepEqual(m.commands["tt-tools"].suggested_key, { default: "Alt+Shift+T" });
  assert.ok(Object.keys(m.commands).length <= 4, "Chrome cho toi da 4 phim tat goi y");
  assert.match(TT, /cfg\.ttButtons && cfg\.ttDownload/, "nut Tai video noi chi hien khi bat ttButtons");
});

test("khong luu dau vet: khong file nao ghi chrome.storage.local; khong tab Thoi gian / lich su; popup khong bo dem", () => {
  const dir = new URL("../extension/an-danh/", import.meta.url);
  for (const f of ["bridge.js", "hook.js", "tiktok.js", "tt-core.js", "popup.js", "background.js"]) {
    const src = readFileSync(new URL(f, dir), "utf8");
    assert.doesNotMatch(src, /storage\.local\.(set|get)\b/, f + " khong doc / ghi storage.local");
    assert.doesNotMatch(src, /ttWatch|ttHistory|byRule|leakAt/, f);
  }
  const tt = readFileSync(new URL("tiktok.js", dir), "utf8");
  assert.doesNotMatch(tt, /\["time", "Thời gian"\]|renderTime|tickWatch/);
  const html = readFileSync(new URL("popup.html", dir), "utf8");
  assert.doesNotMatch(html, /id="(count|byRule|leaks|watch|reset)"/);
  assert.match(html, /Không lưu dấu vết/);
});

test("background: khoi dong -> xoa sach du lieu cu trong storage.local, bo cai dat timer / limitMin, giu cai dat khac", () => {
  let cleared = 0;
  const sync = { tt: { speed: 2, timer: true, limitMin: 30 } };
  const chrome = {
    runtime: { onMessage: { addListener() {} }, onStartup: { addListener() {} }, onInstalled: { addListener() {} }, lastError: undefined },
    downloads: { onChanged: { addListener() {} } },
    tabs: { onUpdated: { addListener() {} }, onRemoved: { addListener() {} } },
    storage: {
      local: { clear: (cb) => { cleared++; cb && cb(); } },
      sync: { get: (d, cb) => cb({ ...d, ...sync }), set: (o) => Object.assign(sync, o) },
      onChanged: { addListener() {} },
    },
  };
  vm.runInNewContext(BG, { chrome });
  assert.equal(cleared, 1);
  assert.deepEqual(plain(sync.tt), { speed: 2 });
});

test("hook: XHR bi chan van 'xong' nhu that (readyState 4, 200, JSON thanh cong gia, co su kien load) – trang khong treo", async () => {
  const page = fakePage(TK);
  const x = new page.window.XMLHttpRequest();
  const got = [];
  x.addEventListener("readystatechange", () => got.push("rs" + x.readyState));
  x.addEventListener("load", () => got.push("load " + x.status));
  x.addEventListener("loadend", () => got.push("loadend"));
  x.open("POST", "/api/story/view/");
  const done = new Promise((r) => { x.addEventListener("loadend", r); setTimeout(r, 2000); });
  x.send("");
  assert.deepEqual(got, [], "su kien chay bat dong bo nhu XHR that");
  await done;
  assert.deepEqual(got, ["rs4", "load 200", "loadend"]);
  assert.deepEqual(JSON.parse(x.responseText), { status_code: 0, statusCode: 0, status_msg: "" });
  assert.equal(page.sent.xhr.length, 0, "khong gui di");
});

test("bridge: chi hien thong bao vai giay khi xem STORY (IG / FB / TikTok); tin nhan, thong ke, huy tha cam xuc -> am tham", async () => {
  const BR = readFileSync(new URL("../extension/an-danh/bridge.js", import.meta.url), "utf8");
  const document = new EventTarget();
  const shown = [];
  document.createElement = () => {
    const el = { style: {}, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, remove() { el.gone = true; } };
    return el;
  };
  document.body = { appendChild: (el) => shown.push(el) };
  const store = {};
  let onChanged;
  const chrome = { storage: { sync: { get: (d, cb) => cb({ ...d, ...store }) }, onChanged: { addListener: (f) => { onChanged = f; } } } };
  let now = 1_000_000;
  const timers = [];
  const ctx = { document, chrome, CustomEvent, requestAnimationFrame: (f) => f(), setTimeout: (f, ms) => timers.push({ f, ms }), Date: { now: () => now } };
  vm.runInNewContext(BR, ctx);
  const fire = (rule) => document.dispatchEvent(new CustomEvent("tdandanh:blocked", { detail: rule }));
  for (const r of ["fb-msg", "ig-msg", "tt-stats", "react-cancel"]) fire(r);
  document.dispatchEvent(new CustomEvent("tdandanh:leak", { detail: "facebook" }));
  assert.equal(shown.length, 0, "tin nhan / thong ke / huy -> khong hien gi");
  fire("ig-story");
  assert.equal(shown.length, 1);
  assert.match(shown[0].textContent, /story Instagram/);
  assert.equal(shown[0].attrs.role, "status");
  assert.ok(timers.some((t) => t.ms === 3000), "tu bien mat sau 3 giay");
  fire("ig-story");
  assert.equal(shown.length, 1, "1 story gui vai lan -> khong hien don");
  now += 4500;
  fire("tt-story");
  assert.equal(shown.length, 2);
  assert.match(shown[1].textContent, /story TikTok/);
  assert.equal(shown[0].gone, true, "thong bao cu bi go truoc khi hien cai moi");
  onChanged({ toast: { newValue: false } }, "sync");
  now += 4500;
  fire("fb-story");
  assert.equal(shown.length, 2, "tat thong bao -> khong hien");
  onChanged({ toast: { newValue: true }, paused: { newValue: true } }, "sync");
  now += 4500;
  fire("fb-story");
  assert.equal(shown.length, 2, "dang tam tat -> khong hien");
});

test("hook: fetch khong bao gio nem loi dong bo (than Request da doc); goi tai len lon chi doc phan dau", async () => {
  const { bodyText, match } = rules();
  const page = fakePage(IG);
  const used = new Request("https://www.instagram.com/api/graphql", { method: "POST", body: "x=1" });
  await used.text();
  const r = page.window.fetch(used);
  assert.ok(r && typeof r.then === "function", "tra Promise, khong nem");
  await r;
  assert.equal(page.sent.fetch.length, 1, "van gui binh thuong");
  const big = new Uint8Array(5_000_000);
  const head = new TextEncoder().encode("fb_api_req_friendly_name=PolarisStoriesV3SeenMutation&");
  big.set(head, 0);
  const t = bodyText(big);
  assert.ok(t.length <= 20000, "chi giai ma 20 KB dau");
  assert.equal(match(IG, "/api/graphql", t, {}), "ig-story");
  assert.equal(bodyText(big.subarray(1)).length <= 20000, true, "TypedArray co offset");
  const view = new Uint8Array(new TextEncoder().encode("..viewSeenAt..").buffer, 2, 10);
  assert.equal(bodyText(view), "viewSeenAt", "ton trong byteOffset / byteLength");
});
