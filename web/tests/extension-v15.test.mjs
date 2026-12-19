// Tien ich Diejj134 v1.5.0 (hoc hoi tu FB AIO / Social AIO – chi y tuong, khong chep ma):
//  - Messenger: doc dung goi MQTT "/ls_req" -> bo / doi rieng tac vu "da xem" ca khi lan voi tin nhan gui di (ban cu de lot);
//  - News Feed Facebook: an quang cao / "Goi y cho ban"; khong tu tai lai feed; tat "Da xem" goc cua Messenger;
//  - social.js: chuot phai anh IG / Threads, phong to anh (Ctrl x2), tai video Threads;
//  - Zalo Web: chan "da xem" / "dang soan tin" bang luat DNR, quyen *.zalo.me chi xin khi bat.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";

const dir = new URL("../extension/an-danh/", import.meta.url);
const read = (f) => readFileSync(new URL(f, dir), "utf8");
const HOOK = read("hook.js");
const BG = read("background.js");
const require = createRequire(import.meta.url);
const social = require("../extension/an-danh/social.js");
const plain = (o) => (o === undefined ? o : JSON.parse(JSON.stringify(o)));

function rules() {
  const mod = { exports: {} };
  vm.runInNewContext(HOOK, { module: mod, URL, URLSearchParams, FormData, TextDecoder, TextEncoder, ArrayBuffer, Uint8Array });
  return mod.exports;
}

const FB = "www.facebook.com";
const SELF = "100012345678901";
const enc = (s) => new TextEncoder().encode(s);

/** Goi MQTT PUBLISH that (QoS 1, co ma goi) chu de "/ls_req" chua danh sach tac vu Lightspeed. */
function mqtt(tasks, { topic = "/ls_req", type = 3, single = false } = {}) {
  const inner = single ? tasks[0] : { epoch_id: 7, tasks, version_id: "1" };
  const payload = enc(JSON.stringify({ app_id: "2220391788200892", payload: JSON.stringify(inner), request_id: 9, type }));
  const t = enc(topic);
  const rest = 2 + t.length + 2 + payload.length;
  const len = [];
  let x = rest;
  do { let d = x % 128; x = Math.floor(x / 128); if (x > 0) d |= 128; len.push(d); } while (x > 0);
  return new Uint8Array([0x32, ...len, t.length >> 8, t.length & 255, ...t, 0x00, 0x2a, ...payload]);
}
const task = (label, payload, id = 1) => ({ label, payload: JSON.stringify(payload), queue_name: "555", task_id: id, failure_count: null });
const SEEN21 = (id) => task("21", { thread_id: 555, last_read_watermark_ts: 1788633948478, sync_group: 1 }, id);
const MSG46 = (id) => task("46", { thread_id: 555, otid: "1", source: 0, text: "chào" }, id);

function decodeTasks(u8, r) {
  const pk = r.mqttParse(u8);
  assert.ok(pk, "goi moi van la MQTT hop le (do dai khop)");
  assert.equal(pk.topic, "/ls_req");
  assert.deepEqual([...pk.id], [0x00, 0x2a], "giu nguyen ma goi");
  const outer = JSON.parse(new TextDecoder().decode(pk.payload));
  return JSON.parse(outer.payload).tasks;
}

test("MQTT: tach / dong goi lai dung chuan (do dai nhieu byte, QoS 1), sai do dai -> null", () => {
  const r = rules();
  const big = mqtt([MSG46(1), task("46", { text: "x".repeat(400) }, 2)]);
  assert.ok(big[1] & 128, "do dai > 127 -> 2 byte");
  const pk = r.mqttParse(big);
  assert.equal(pk.topic, "/ls_req");
  assert.deepEqual([...r.mqttBuild(pk, pk.payload)], [...big], "dong goi lai y het");
  assert.equal(r.mqttParse(big.subarray(0, big.length - 1)), null, "thieu byte");
  assert.equal(r.mqttParse(new Uint8Array([0x0f, 0x70, 0x00, 0x02, 0x7b, 0x7d])), null, "khong phai PUBLISH (khung gateway)");
  assert.equal(r.mqttParse(new Uint8Array([0x30, 0xff, 0xff, 0xff, 0xff, 0x01])), null, "do dai qua 4 byte");
});

test("Messenger MQTT: khung lan 'da xem' + gui tin -> doi tac vu 21 sang chinh minh, giu tin nhan; khong con lot", () => {
  const r = rules();
  const on = { fbDm: true };
  // truoc day: khung lan -> "leak" (gui ca bao da xem)
  const mixed = mqtt([SEEN21(1), MSG46(2)]);
  assert.equal(r.wsVerdict(FB, new TextDecoder().decode(mixed), on), "leak");
  const out = r.wsRewrite(FB, mixed, on, SELF);
  assert.ok(out instanceof Uint8Array || (out && out.length > 0));
  const tasks = decodeTasks(out, r);
  assert.equal(tasks.length, 2);
  assert.deepEqual(JSON.parse(tasks[0].payload), { thread_id: SELF, last_read_watermark_ts: 1788633948478, sync_group: 1 }, "da xem cuoc tro chuyen cua chinh ban");
  assert.equal(tasks[0].queue_name, SELF);
  assert.equal(tasks[0].task_id, 1, "giu ma tac vu -> may chu tra loi binh thuong, trang khong gui lai");
  assert.deepEqual(JSON.parse(tasks[1].payload).text, "chào", "tin nhan gui di nguyen ven");
  // 72 / 235 lan tin nhan -> bo rieng tac vu do
  const t2 = decodeTasks(r.wsRewrite(FB, mqtt([task("72", { thread_key: 555 }, 1), MSG46(2)]), on, SELF), r);
  assert.deepEqual(t2.map((t) => t.label), ["46"]);
  // chi toan 72 -> khong con gi de gui
  assert.equal(r.wsRewrite(FB, mqtt([task("72", { thread_key: 555 }), task("235", { thread_key: 555 }, 2)]), on, SELF), "drop");
  // chi 21: co ma tai khoan -> doi (nhu FB AIO), khong co -> bo
  assert.equal(decodeTasks(r.wsRewrite(FB, mqtt([SEEN21(1)]), on, SELF), r).length, 1);
  assert.equal(r.wsRewrite(FB, mqtt([SEEN21(1)]), on, ""), "drop");
  assert.equal(r.wsRewrite(FB, mqtt([SEEN21(1)]), on, "abc"), "drop", "ma tai khoan khong hop le -> khong dung");
});

test("Messenger MQTT: khong dung khi tat / trang khac / chu de khac / khung khong co da xem / 1 tac vu", () => {
  const r = rules();
  const on = { fbDm: true };
  assert.equal(r.wsRewrite(FB, mqtt([SEEN21(1), MSG46(2)]), { fbDm: false }, SELF), null, "tat cong tac");
  assert.equal(r.wsRewrite("www.instagram.com", mqtt([SEEN21(1)]), { igDm: true, fbDm: true }, SELF), null, "Instagram: giu cach cu");
  assert.equal(r.wsRewrite(FB, mqtt([SEEN21(1)], { topic: "/ls_app_settings" }), on, SELF), null);
  assert.equal(r.wsRewrite(FB, mqtt([MSG46(1), task("145", { cursor: "x" }, 2)]), on, SELF), null, "khong co da xem -> gui nguyen");
  assert.equal(r.wsRewrite(FB, mqtt([task("3", { thread_key: 1, is_typing: 1 })], { single: true, type: 4 }), on, SELF), null, "dang nhap: wsVerdict chan nhu cu");
  assert.equal(r.wsRewrite(FB, new Uint8Array([0x32, 0x03, 0x00, 0x01, 0x41]), on, SELF), null);
  assert.equal(r.selfIdFrom("datr=x; c_user=" + SELF + "; xs=1"), SELF);
  assert.equal(r.selfIdFrom("c_user=abc"), "");
  assert.equal(r.selfIdFrom(undefined), "");
});

test("hook: WebSocket.send gui khung MQTT da sua (cung kieu ArrayBuffer / Uint8Array), khung gateway cu van chan nhu truoc", () => {
  const sent = [];
  class WebSocket { send(d) { sent.push(d); } }
  const document = new EventTarget();
  document.cookie = "c_user=" + SELF + "; xs=1";
  const events = [];
  document.addEventListener("tdandanh:blocked", (e) => events.push(e.detail));
  const window = { fetch: async () => new Response("{}"), WebSocket };
  vm.runInNewContext(HOOK, { window, document, navigator: {}, location: { hostname: FB }, CustomEvent, Response, Request, URLSearchParams, FormData, TextDecoder, TextEncoder, ArrayBuffer, Uint8Array, WeakMap, JSON, Promise, WebSocket, setTimeout, setInterval, clearInterval });
  const ws = new WebSocket();
  const mixed = mqtt([SEEN21(1), MSG46(2)]);
  document.dispatchEvent(new CustomEvent("tdandanh:config", { detail: JSON.stringify({ fbDm: false }) }));
  ws.send(mixed);
  assert.equal(sent.at(-1), mixed, "tat cong tac -> gui nguyen");
  document.dispatchEvent(new CustomEvent("tdandanh:config", { detail: JSON.stringify({ fbDm: true }) }));
  ws.send(mixed.slice().buffer);
  const r = rules();
  assert.ok(sent.at(-1) instanceof ArrayBuffer || Object.prototype.toString.call(sent.at(-1)) === "[object ArrayBuffer]", "gui ArrayBuffer -> nhan ArrayBuffer");
  const tasks = decodeTasks(new Uint8Array(sent.at(-1)), r);
  assert.equal(JSON.parse(tasks[0].payload).thread_id, SELF);
  ws.send(mixed);
  assert.equal(JSON.parse(decodeTasks(sent.at(-1), r)[0].payload).thread_id, SELF);
  const n = sent.length;
  ws.send(mqtt([task("72", { thread_key: 555 })]));
  assert.equal(sent.length, n, "chi toan da xem -> khong gui");
  ws.send(mqtt([MSG46(1)]));
  assert.equal(sent.length, n + 1, "tin nhan thuong di qua");
  assert.deepEqual(events, ["fb-msg", "fb-msg", "fb-msg"], "am tham: chi su kien noi bo, khong thong bao");
});

test("News Feed: an quang cao / goi y theo cong tac; muc thuong khong bao gio bi an", () => {
  const { feedHide } = rules();
  const ad = { category: "SPONSORED", node: { id: "1" } };
  const ad2 = { category: "ORGANIC", node: { sponsored_data: { ad_id: "9" } } };
  const sug = { category: "ORGANIC", min_gap_type_index_string: "3", node: {} };
  const normal = { category: "ORGANIC", min_gap_type_index_string: "0", node: { id: "2" } };
  const all = { fbNoAds: true, fbNoSuggest: true };
  assert.equal(feedHide(ad, all, 3), "ad");
  assert.equal(feedHide(ad2, all, 3), "ad");
  assert.equal(feedHide(sug, all, 3), "suggest");
  assert.equal(feedHide(normal, all, 3), null);
  assert.equal(feedHide(ad, { fbNoSuggest: true }, 3), null, "tat an quang cao");
  assert.equal(feedHide(sug, { fbNoAds: true }, 3), null, "tat an goi y");
  assert.equal(feedHide(sug, all, null), null, "khong biet IFR -> khong an");
  assert.equal(feedHide(null, all, 3), null);
  assert.equal(feedHide({ min_gap_type_index_string: null }, all, 0), null);
});

test("hook Facebook: khong tu tai lai feed (trang 'luon hien') chi khi bat; an quang cao boc CometNewsFeedUnit qua requireLazy", async () => {
  class Document extends EventTarget {}
  Object.defineProperty(Document.prototype, "hidden", { configurable: true, get: () => true });
  Object.defineProperty(Document.prototype, "visibilityState", { configurable: true, get: () => "hidden" });
  Document.prototype.hasFocus = () => false;
  const document = new Document();
  const lazy = [];
  const window = new EventTarget();
  window.fetch = async () => new Response("{}");
  window.requireLazy = (names, cb) => lazy.push([names, cb]);
  vm.runInNewContext(HOOK, { window, document, Document, navigator: {}, location: { hostname: FB }, CustomEvent, Event, Response, Request, URLSearchParams, FormData, TextDecoder, TextEncoder, ArrayBuffer, Uint8Array, WeakMap, JSON, Promise, setTimeout, setInterval, clearInterval });
  assert.equal(document.hidden, true, "mac dinh: trang that");
  assert.equal(document.hasFocus(), false);
  assert.equal(lazy.length, 0, "chua bat -> khong dong vao React cua Facebook");
  document.dispatchEvent(new CustomEvent("tdandanh:config", { detail: JSON.stringify({ fbNoRefresh: true, fbNoAds: true }) }));
  assert.equal(document.hidden, false);
  assert.equal(document.visibilityState, "visible");
  assert.equal(document.hasFocus(), true);
  assert.equal(lazy.length, 1);
  assert.deepEqual(plain(lazy[0][0]), ["CometNewsFeedUnit.react", "react", "MinGapType"]);
  const inner = (p) => "unit:" + p.edge.node.id;
  const unit = { $$typeof: "memo", type: inner };
  const React = { createElement: (t, p) => t(p) };
  lazy[0][1](unit, React, { IFR: 3 });
  assert.notEqual(unit.type, inner);
  assert.equal(unit.type({ edge: { category: "SPONSORED", node: { id: "1" } } }), null, "quang cao -> rong");
  assert.equal(unit.type({ edge: { category: "ORGANIC", node: { id: "2" } } }), "unit:2");
  lazy[0][1](unit, React, { IFR: 3 });
  const once = unit.type;
  assert.equal(once.__tdFeed, true, "khong boc 2 lan");
  document.dispatchEvent(new CustomEvent("tdandanh:config", { detail: JSON.stringify({ fbNoRefresh: false, fbNoAds: false }) }));
  assert.equal(document.hidden, true, "tat -> tra lai nhu cu");
  assert.equal(unit.type({ edge: { category: "SPONSORED", node: { id: "1" } } }), "unit:1", "tat -> hien lai quang cao");
});

test("social.js: anh lon nhat tu srcset, video Threads chi tu may chu media cua Meta", () => {
  assert.equal(social.bestSrc("https://a/1.jpg 320w, https://a/2.jpg 1080w, https://a/3.jpg 640w", "https://a/0.jpg"), "https://a/2.jpg");
  assert.equal(social.bestSrc("https://a/1.jpg 1x, https://a/2.jpg 2x", "https://a/0.jpg"), "https://a/2.jpg");
  assert.equal(social.bestSrc("", "https://a/0.jpg"), "https://a/0.jpg");
  assert.equal(social.bestSrc("javascript:alert(1) 9999w", "https://a/0.jpg"), "https://a/0.jpg", "chi https");
  const v = (src, cur = "") => ({ src, currentSrc: cur, querySelectorAll: () => [] });
  assert.equal(social.threadsVideoUrl(v("https://scontent-sin6-1.cdninstagram.com/o1/v/t16/f2/m69/a.mp4?x=1")), "https://scontent-sin6-1.cdninstagram.com/o1/v/t16/f2/m69/a.mp4?x=1");
  assert.equal(social.threadsVideoUrl(v("https://video.xx.fbcdn.net/v/a.mp4")), "https://video.xx.fbcdn.net/v/a.mp4");
  assert.equal(social.threadsVideoUrl(v("blob:https://www.threads.com/abc")), "", "luong phan doan -> khong tai duoc");
  assert.equal(social.threadsVideoUrl(v("https://cdninstagram.com.evil.net/a.mp4")), "");
  assert.equal(social.threadsVideoUrl(null), "");
  assert.equal(social.siteOf("www.threads.com"), "threads");
  assert.equal(social.siteOf("www.threads.net"), "threads");
  assert.equal(social.siteOf("www.instagram.com"), "instagram");
  assert.equal(social.siteOf("evilthreads.com"), null);
});

test("background: tai video Threads chi tu trang Threads + may chu Meta, luu Threads/*.mp4; luat Zalo theo cong tac", async () => {
  let onMessage;
  const calls = [];
  const session = [];
  const store = { paused: false, zaloSeen: true, zaloTyping: false };
  let onChanged;
  const chrome = {
    runtime: { onMessage: { addListener: (f) => { onMessage = f; } }, lastError: undefined },
    downloads: { download: (o, cb) => { calls.push(o); cb(calls.length); }, onChanged: { addListener() {} } },
    tabs: { sendMessage() {} },
    declarativeNetRequest: { updateSessionRules: (o, cb) => { session.push(o); cb && cb(); } },
    storage: { sync: { get: (d, cb) => cb({ ...d, ...store }) }, onChanged: { addListener: (f) => { onChanged = f; } } },
  };
  vm.runInNewContext(BG, { chrome, setTimeout, clearTimeout, Date });
  const ask = (msg, sender) => new Promise((resolve) => {
    const r = onMessage(msg, sender, resolve);
    if (r === false) setTimeout(() => resolve(undefined), 10);
  });
  const th = { tab: { id: 3, url: "https://www.threads.com/@a/post/1" }, url: "https://www.threads.com/@a/post/1" };
  assert.deepEqual(plain(await ask({ type: "th-download", url: "https://scontent.cdninstagram.com/v/a.mp4" }, th)), { ok: true });
  assert.match(calls[0].filename, /^Threads\/threads_\d{8}_\d{6}\.mp4$/);
  assert.equal(calls[0].saveAs, false);
  assert.deepEqual(plain(await ask({ type: "th-download", url: "https://evil.com/a.mp4" }, th)), { ok: false });
  const ig = { tab: { id: 4, url: "https://www.instagram.com/" }, url: "https://www.instagram.com/" };
  assert.deepEqual(plain(await ask({ type: "th-download", url: "https://scontent.cdninstagram.com/v/a.mp4" }, ig)), { ok: false }, "chi tu Threads");
  assert.equal(calls.length, 1);
  // Zalo: khoi dong -> dat luat theo cai dat
  const last = () => plain(session.at(-1));
  assert.deepEqual(last().removeRuleIds, [9101, 9103, 9104, 9105, 9102, 9106, 9107, 9108, 9109, 9110, 9111, 9112, 9113, 9114]);
  assert.deepEqual(last().addRules.map((x) => x.condition.urlFilter), [
    "||chat.zalo.me/api/message/seenv2", "||chat.zalo.me/api/group/seenv2", "||zaloapp.com/api/message/seenv2", "||zaloapp.com/api/group/seenv2",
  ], "dung duong dan API that cua Zalo Web (seenv2), ca tin nhan 1-1 lan nhom");
  assert.deepEqual(last().addRules[0].action, { type: "block" });
  assert.deepEqual(last().addRules[0].condition.initiatorDomains, ["chat.zalo.me"], "chi yeu cau do chinh Zalo Web gui");
  store.zaloTyping = true;
  onChanged({ zaloTyping: { newValue: true } }, "sync");
  assert.deepEqual(last().addRules.map((x) => x.id), [9101, 9103, 9104, 9105, 9102, 9106, 9107, 9108]);
  assert.ok(last().addRules.every((x) => x.condition.resourceTypes.includes("xmlhttprequest")));
  store.paused = true;
  onChanged({ paused: { newValue: true } }, "sync");
  assert.deepEqual(last().addRules, [], "tam tat -> khong chan");
});

test("background v1.6: Zalo mac dinh BAT da xem + dang soan (cai dat trong), 'da nhan' tuy chon", () => {
  const session = [];
  const chrome = {
    runtime: { onMessage: { addListener() {} }, lastError: undefined },
    downloads: { download() {}, onChanged: { addListener() {} } },
    tabs: { sendMessage() {} },
    declarativeNetRequest: { updateSessionRules: (o, cb) => { session.push(o); cb && cb(); } },
    storage: { sync: { get: (d, cb) => cb({ ...d }) }, onChanged: { addListener() {} } },
  };
  vm.runInNewContext(BG, { chrome, setTimeout, clearTimeout, Date });
  const urls = plain(session.at(-1)).addRules.map((x) => x.condition.urlFilter);
  assert.ok(urls.includes("||chat.zalo.me/api/message/seenv2"));
  assert.ok(urls.includes("||chat.zalo.me/api/group/typing"));
  assert.ok(!urls.some((u) => /delivered/.test(u)), "da nhan: tat san");
});

test("manifest v1.6: Zalo chan bang declarativeNetRequest (khong xin quyen doc trang Zalo), social.js chi tren IG / FB / Threads", () => {
  const m = JSON.parse(read("manifest.json"));
  assert.equal(m.optional_host_permissions, undefined, "khong can quyen tuy chon nao");
  assert.deepEqual(m.permissions, ["storage", "downloads", "declarativeNetRequest", "declarativeNetRequestWithHostAccess"]);
  assert.ok(!m.host_permissions.some((h) => /zalo|threads/.test(h)), "khong xin quyen may chu moi luc cai");
  const s = m.content_scripts.find((c) => c.js.includes("social.js"));
  assert.deepEqual(s.matches, ["https://*.instagram.com/*", "https://*.facebook.com/*", "https://*.threads.com/*", "https://*.threads.net/*"]);
  assert.equal(s.world, undefined, "ISOLATED: khong lo ham cua tien ich cho trang");
  assert.ok(!JSON.stringify(m).includes("<all_urls>"));
  // popup: cong tac moi tat mac dinh, moi khoa co o; bridge chuyen khoa Facebook cho hook
  const js = read("popup.js");
  const html = read("popup.html");
  for (const k of ["fbReceiptsOff", "fbNoAds", "fbNoSuggest", "fbNoRefresh", "igRightClick", "zoomImg", "thDownload", "zaloDelivered"]) {
    assert.match(js, new RegExp(`${k}: false`), `${k} tat mac dinh`);
    assert.match(html, new RegExp(`id="${k}"`), `thieu o ${k}`);
  }
  for (const k of ["igDm", "fbDm", "dmShield", "zaloSeen", "zaloTyping"]) {
    assert.match(js, new RegExp(`${k}: true`), `v1.6: ${k} bat mac dinh`);
    assert.match(html, new RegExp(`id="${k}"`), `thieu o ${k}`);
  }
  assert.doesNotMatch(js, /chrome\.permissions\.request/, "khong con hop thoai xin quyen Zalo");
  const bridge = read("bridge.js");
  assert.match(bridge, /"fbReceiptsOff"\]/, "tat 'Da xem' goc thuoc nhom an danh (Tam tat -> khong ap dung)");
  for (const k of ["fbNoAds", "fbNoSuggest", "fbNoRefresh"]) assert.match(bridge, new RegExp(`"${k}"`));
  // khong luu dau vet, khong goi mang ra ngoai
  const sj = read("social.js");
  assert.doesNotMatch(sj, /storage\.local|fetch\(|XMLHttpRequest/);
  assert.ok(!(sj.match(/https?:\/\/[^\s"'`)]*/g) || []).length, "social.js khong co dia chi mang");
});
