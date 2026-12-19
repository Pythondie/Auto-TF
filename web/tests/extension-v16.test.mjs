// Tien ich Diejj134 v1.6.0 – "chan toi da" bao da xem story / tin nhan:
//  - ten truy van GraphQL lay ca tu header X-FB-Friendly-Name (Meta 2026 co luc chi gui o header);
//  - Messenger 2026: socket gateway (wss://gateway.facebook.com/ws/lightspeed) – bo rieng tac vu 21 "da doc", is_typing 1 -> 0,
//    tu bao trang "tac vu da xong" khi may chu xac nhan luong (khong de trang gui lai mai, ket hang doi);
//  - Instagram: "da doc" gui tu SharedWorker -> va fetch / XHR ben trong worker;
//  - trang tin nhan: trang tuong tab dang an -> khong danh dau da doc tu goc (ca chat ma hoa dau cuoi);
//  - tin nhan IG / FB BAT san; Zalo dung duong dan API that (seenv2 / typing / deliveredv2).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const dir = new URL("../extension/an-danh/", import.meta.url);
const read = (f) => readFileSync(new URL(f, dir), "utf8");
const HOOK = read("hook.js");
const enc = (s) => new TextEncoder().encode(s);
const dec = (u) => new TextDecoder().decode(u);

function rules() {
  const mod = { exports: {} };
  vm.runInNewContext(HOOK, { module: mod, URL, URLSearchParams, FormData, TextDecoder, TextEncoder, ArrayBuffer, Uint8Array });
  return mod.exports;
}

const IG = "www.instagram.com";
const FB = "www.facebook.com";
const MS = "www.messenger.com";
const BIGID = "7312345678901234567";

/** 1 lan gui tren socket gateway: mo luong 3 + khung du lieu (type 3, danh sach tac vu) + ping. */
function gwSend(r, tasks, stream = 3) {
  const inner = JSON.stringify({ epoch_id: 1, tasks, version_id: "1" }).replace("\"epoch_id\":1", `"epoch_id":${BIGID}`);
  const outer = `{"app_id":"2220391788200892","payload":${JSON.stringify(inner)},"request_id":${BIGID},"type":3}`;
  const json = enc(outer);
  const body = new Uint8Array(2 + json.length);
  body[0] = 4;
  body.set(json, 2);
  return r.gwWrite([{ type: 15, stream, body: new Uint8Array([1]) }, { type: 13, stream, body }, { raw: new Uint8Array([9]) }]);
}
const T = (label, payload, id) => ({ label: String(label), payload: JSON.stringify(payload), queue_name: "q", task_id: id });
const innerTasks = (frameBody) => JSON.parse(JSON.parse(dec(frameBody.subarray(2))).payload).tasks;

test("ten truy van tu header X-FB-Friendly-Name: story / tin nhan van bi nhan ra khi than khong co ten", () => {
  const r = rules();
  assert.equal(r.friendlyName({ "X-FB-Friendly-Name": "PolarisStoriesV3SeenMutation" }, ""), "PolarisStoriesV3SeenMutation");
  assert.equal(r.friendlyName([["x-fb-friendly-name", "A"]], ""), "A");
  assert.equal(r.friendlyName(new Headers({ "x-fb-friendly-name": "B" }), ""), "B");
  assert.equal(r.friendlyName(null, "a=1&fb_api_req_friendly_name=storiesUpdateSeenStateMutation&b=2"), "storiesUpdateSeenStateMutation");
  assert.equal(r.friendlyName(null, "x=1"), "");
  const body = "av=1&doc_id=123&variables=%7B%7D";
  assert.equal(r.match(IG, "/api/graphql", body, {}, "POST", "PolarisStoriesV3SeenMutation"), "ig-story");
  assert.equal(r.match(IG, "/api/graphql", body, {}, "POST", "PolarisAPIReelSeenMutation"), "ig-story");
  assert.equal(r.match(FB, "/api/graphql/", body, {}, "POST", "storiesUpdateSeenStateMutation"), "fb-story");
  assert.equal(r.match(IG, "/api/graphql", body, { igDm: true }, "POST", "useIGDMarkThreadAsReadValidationMutation"), "ig-msg");
  assert.equal(r.match(IG, "/api/graphql", body, { igDm: true }, "POST", "useIGDMarkThreadAsReadMutation"), "ig-msg");
  assert.equal(r.match(IG, "/api/graphql", body, { igDm: false }, "POST", "useIGDMarkThreadAsReadMutation"), null, "tat cong tac -> khong chan");
  assert.equal(r.match(IG, "/api/graphql", body, { igDm: true }, "POST", "IGDSendTextMessageMutation"), null, "gui tin -> di binh thuong");
  assert.equal(r.match(IG, "/api/graphql", body, {}, "POST", "PolarisStoriesV3ReelPageGalleryQuery"), null, "tai story -> di binh thuong");
  assert.equal(r.match(IG, "/api/v1/media/seen/", "x=1", {}, "POST"), "ig-story");
  assert.equal(r.reactGuard(IG, "/api/graphql", body, {}, "PolarisStoriesV3LikeMutation"), "ig-react", "hoi lai cam xuc ca khi ten chi o header");
});

test("hook fetch / XHR: ten chi nam o header -> van chan va tra ket qua gia", async () => {
  const net = [];
  const document = new EventTarget();
  const events = [];
  document.addEventListener("tdandanh:blocked", (e) => events.push(e.detail));
  class XHR extends EventTarget {
    open() {}
    setRequestHeader() {}
    send() { net.push("xhr"); }
  }
  const window = { fetch: async (u) => { net.push(String(u)); return new Response("real"); }, XMLHttpRequest: XHR, addEventListener() {} };
  vm.runInNewContext(HOOK, { window, document, navigator: {}, location: { hostname: IG, pathname: "/stories/a/1/", href: "https://www.instagram.com/stories/a/1/" }, CustomEvent, Response, Request, Headers, URLSearchParams, FormData, TextDecoder, TextEncoder, ArrayBuffer, Uint8Array, WeakMap, JSON, Promise, setTimeout, Event, XMLHttpRequest: XHR });
  const res = await window.fetch("/api/graphql", { method: "POST", headers: { "X-FB-Friendly-Name": "PolarisStoriesV3SeenMutation" }, body: "doc_id=1" });
  assert.equal(await res.text(), "{\"data\":{},\"status\":\"ok\"}");
  const req = new Request("https://www.instagram.com/api/graphql", { method: "POST", headers: { "x-fb-friendly-name": "useIGDMarkThreadAsReadMutation" }, body: "doc_id=2" });
  await window.fetch(req);
  assert.deepEqual(net, [], "khong goi mang");
  const x = new window.XMLHttpRequest();
  x.open("POST", "/api/graphql");
  x.setRequestHeader("X-FB-Friendly-Name", "PolarisStoriesV3SeenMutation");
  x.send("doc_id=3");
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(net, [], "XHR: khong goi mang");
  await window.fetch("/api/graphql", { method: "POST", headers: { "X-FB-Friendly-Name": "PolarisFeedQuery" }, body: "doc_id=4" });
  assert.deepEqual(net, ["/api/graphql"], "truy van khac di binh thuong");
  assert.deepEqual(events.slice(0, 3), ["ig-story", "ig-msg", "ig-story"]);
});

test("gateway Messenger: bo rieng tac vu 21, is_typing 1 -> 0, giu dung so 19 chu so, khung khac nguyen ven", () => {
  const r = rules();
  const u8 = gwSend(r, [T(46, { text: "hi" }, 7), T(21, { thread_id: 1, sync_group: 95 }, 8), T(3, { thread_key: 1, is_typing: 1 }, 9)]);
  assert.equal(r.gwRewrite(FB, u8, { fbDm: false }), null, "tat cong tac -> khong sua");
  assert.equal(r.gwRewrite("www.tiktok.com", u8, { fbDm: true }), null);
  const out = r.gwRewrite(MS, u8, { fbDm: true });
  const fr = r.gwFrames(out.bytes);
  assert.equal(fr.length, 3);
  assert.equal(fr[0].type, 15);
  assert.equal(fr[2].type, 9);
  assert.equal(fr[1].body[0], 4, "giu so thu tu 2 byte");
  const text = dec(fr[1].body.subarray(2));
  assert.ok(text.includes(`"request_id":${BIGID}`) && text.includes(BIGID), "so lon khong bi lam tron");
  const tasks = innerTasks(fr[1].body);
  assert.deepEqual(tasks.map((t) => t.label), ["46", "3"]);
  assert.equal(JSON.parse(tasks[1].payload).is_typing, 0);
  assert.equal(JSON.parse(tasks[0].payload).text, "hi");
  assert.equal(out.answers.length, 1);
  assert.deepEqual([...out.answers[0].tasks], ["8"]);
  assert.equal(out.answers[0].stream, 3);
  // khong co gi de sua -> null (gui nguyen goc)
  assert.equal(r.gwRewrite(FB, gwSend(r, [T(46, { text: "hi" }, 1)]), { fbDm: true }), null);
  // khong phai gateway (goi MQTT 0x30...) -> null
  assert.equal(r.gwFrames(new Uint8Array([0x32, 3, 0, 1, 97])), null);
  // do dai sai -> null
  assert.equal(r.gwFrames(new Uint8Array([13, 1, 0, 50, 0, 0, 1])), null);
});

test("gateway: khung 'tac vu da xong' dung cau truc taskExists + removeTask, so 19 chu so khong ngoac", () => {
  const r = rules();
  const out = r.gwRewrite(FB, gwSend(r, [T(21, { thread_id: 1 }, 8)]), { fbDm: true });
  const done = r.gwFrames(r.gwDoneFrame(out.answers[0]));
  assert.equal(done.length, 1);
  assert.equal(done[0].type, 13);
  assert.equal(done[0].stream, 3);
  const text = dec(done[0].body.subarray(2));
  assert.ok(text.startsWith(`{"request_id":${BIGID},`));
  const msg = JSON.parse(text);
  assert.deepEqual(msg.sp, ["taskExists", "removeTask"]);
  assert.equal(msg.target, 3);
  assert.deepEqual(JSON.parse(msg.payload).step, [1, [4, 0, 1, [5, "taskExists", [19, "8"]]], [23, [2, 0], [1, [5, "removeTask", [19, "8"], [9]]]]]);
});

test("hook WebSocket gateway: gui ban da sua, may chu xac nhan luong -> trang nhan 'da xong' (khong len may chu)", async () => {
  const r = rules();
  const sent = [];
  class WebSocket extends EventTarget {
    constructor() { super(); this.binaryType = "arraybuffer"; }
    send(d) { sent.push(d); }
  }
  const document = new EventTarget();
  const window = { fetch: async () => new Response("{}"), WebSocket, addEventListener() {} };
  vm.runInNewContext(HOOK, { window, document, navigator: {}, location: { hostname: MS, pathname: "/t/1", href: "https://www.messenger.com/t/1" }, CustomEvent, Response, Request, URLSearchParams, FormData, TextDecoder, TextEncoder, ArrayBuffer, Uint8Array, WeakMap, Map, JSON, Promise, WebSocket, MessageEvent, Blob, setTimeout });
  const ws = new WebSocket();
  const got = [];
  ws.addEventListener("message", (e) => got.push(e.data));
  const u8 = gwSend(r, [T(21, { thread_id: 1 }, 8), T(46, { text: "hi" }, 9)], 5);
  ws.send(u8.buffer.slice(0));
  assert.equal(sent.length, 1);
  assert.ok(sent[0] instanceof ArrayBuffer, "gui ArrayBuffer -> van la ArrayBuffer");
  assert.deepEqual(innerTasks(r.gwFrames(new Uint8Array(sent[0]))[1].body).map((t) => t.label), ["46"], "mac dinh v1.6: bat san");
  // may chu xac nhan luong 5 (gia lap khung den tu mang)
  const ack = r.gwWrite([{ type: 12, stream: 5, body: new Uint8Array([4, 0]) }]);
  const ev = new MessageEvent("message", { data: ack.buffer });
  Object.defineProperty(ev, "isTrusted", { value: true });
  ws.dispatchEvent(ev);
  assert.equal(got.length, 2, "trang nhan ACK + khung 'da xong'");
  const done = r.gwFrames(new Uint8Array(got[1]));
  assert.equal(done[0].stream, 5);
  assert.match(dec(done[0].body.subarray(2)), /removeTask/);
  assert.equal(sent.length, 1, "khung 'da xong' khong gui len may chu");
  // ACK lan 2 cung luong -> khong bao lai
  ws.dispatchEvent(ev);
  assert.equal(got.length, 3);
  // khung khong co gi de sua -> gui dung doi tuong goc
  const plainU8 = gwSend(r, [T(46, { text: "a" }, 1)]);
  ws.send(plainU8);
  assert.equal(sent.at(-1), plainU8);
});

test("trang tin nhan: trang tuong tab dang an (document.hidden) khi bat tin nhan; trang khac / tat -> that", () => {
  const r = rules();
  assert.equal(r.pageMode(MS, "/t/123", { fbDm: true }), "hidden");
  assert.equal(r.pageMode(FB, "/messages/t/1", { fbDm: true }), "hidden");
  assert.equal(r.pageMode(IG, "/direct/t/1", { igDm: true }), "hidden");
  assert.equal(r.pageMode(IG, "/direct/inbox/", { igDm: true }), "hidden");
  assert.equal(r.pageMode(IG, "/stories/a/1/", { igDm: true }), null, "story van phat binh thuong");
  assert.equal(r.pageMode(FB, "/", { fbDm: true }), null);
  assert.equal(r.pageMode(MS, "/t/1", { fbDm: false }), null);
  assert.equal(r.pageMode(MS, "/t/1", { fbDm: true, dmShield: false }), null);
  assert.equal(r.pageMode(FB, "/", { fbNoRefresh: true }), "visible");
  assert.equal(r.pageMode("www.tiktok.com", "/", { ttBgPlay: true }), "visible");

  class Document extends EventTarget {}
  Object.defineProperty(Document.prototype, "hidden", { configurable: true, get() { return false; } });
  Object.defineProperty(Document.prototype, "visibilityState", { configurable: true, get() { return "visible"; } });
  Document.prototype.hasFocus = () => true;
  const document = new Document();
  const location = { hostname: IG, pathname: "/direct/t/1", href: "https://www.instagram.com/direct/t/1" };
  const winT = new EventTarget();
  const window = { fetch: async () => new Response("{}"), addEventListener: winT.addEventListener.bind(winT) };
  vm.runInNewContext(HOOK, { window, document, Document, navigator: {}, location, CustomEvent, Response, Request, URLSearchParams, FormData, TextDecoder, TextEncoder, ArrayBuffer, Uint8Array, WeakMap, JSON, Promise, setTimeout });
  assert.equal(document.hidden, true, "v1.6: bat san");
  assert.equal(document.visibilityState, "hidden");
  assert.equal(document.hasFocus(), false);
  location.pathname = "/";
  assert.equal(document.hidden, false, "roi trang tin nhan (SPA) -> that ngay");
  assert.equal(document.hasFocus(), true);
  location.pathname = "/direct/t/1";
  document.dispatchEvent(new CustomEvent("tdandanh:config", { detail: JSON.stringify({ igDm: false }) }));
  assert.equal(document.hidden, false, "tat tin nhan -> that");
});

test("worker: doan mo dau va fetch / XHR trong worker roi importScripts dung file goc; module / khac nguon -> khong boc", async () => {
  const r = rules();
  assert.equal(r.wrapWorkerUrl("/static_resources/webworker/init_script/x", "https://www.instagram.com/direct/"), "https://www.instagram.com/static_resources/webworker/init_script/x");
  assert.equal(r.wrapWorkerUrl("https://static.cdninstagram.com/w.js", "https://www.instagram.com/"), null);
  assert.equal(r.wrapWorkerUrl("/w.js", "https://www.instagram.com/", { type: "module" }), null);
  assert.equal(r.wrapWorkerUrl("blob:https://www.instagram.com/1", "https://www.instagram.com/"), null);
  const bare = r.workerPrelude("https://www.instagram.com/w.js", { dm: false, story: false });
  assert.ok(bare.endsWith("importScripts(\"https://www.instagram.com/w.js\");"));
  assert.doesNotMatch(bare, /FAKE/, "tat ca cong tac -> chi sua duong dan, khong chan gi");
  const calls = [];
  class XHR extends EventTarget {
    open() {}
    setRequestHeader() {}
    send() { calls.push("xhr"); }
  }
  const ctx = {
    Request, Response, URL, URLSearchParams, FormData, TextDecoder, ArrayBuffer, Promise, setTimeout, Event, decodeURIComponent, WeakMap, XMLHttpRequest: XHR,
    importScripts: (u) => calls.push("import " + u),
    fetch: (u) => { calls.push("net " + u); return Promise.resolve(new Response("real")); },
  };
  ctx.self = ctx;
  vm.runInNewContext(r.workerPrelude("https://www.instagram.com/w.js", { dm: true, story: true }), ctx);
  assert.deepEqual(calls, ["import https://www.instagram.com/w.js"]);
  const a = await ctx.fetch("https://www.instagram.com/api/graphql", { method: "POST", headers: { "X-FB-Friendly-Name": "useIGDMarkThreadAsReadValidationMutation" }, body: "doc_id=1" });
  assert.equal(await a.text(), "{\"data\":{},\"status\":\"ok\"}");
  const b = await ctx.fetch(new Request("https://www.instagram.com/api/graphql", { method: "POST", body: "fb_api_req_friendly_name=PolarisStoriesV3SeenMutation" }));
  assert.equal(await b.text(), "{\"data\":{},\"status\":\"ok\"}");
  const c = await ctx.fetch("https://www.instagram.com/api/graphql", { method: "POST", body: "fb_api_req_friendly_name=IGDSendTextMessageMutation" });
  assert.equal(await c.text(), "real");
  const x = new ctx.XMLHttpRequest();
  x.open("POST", "/api/graphql");
  x.setRequestHeader("X-FB-Friendly-Name", "useIGDMarkThreadAsReadMutation");
  x.send("doc_id=1");
  assert.deepEqual(calls.slice(1), ["net https://www.instagram.com/api/graphql"], "chi tin nhan thuong len mang");
  // worker blob: duong dan tuong doi trong ma goc -> doi ve dia chi file goc (khong thi "Failed to parse URL")
  await ctx.fetch("/api/graphql?w=sync", { method: "POST", body: "fb_api_req_friendly_name=IGDThreadListQuery" });
  assert.equal(calls.at(-1), "net https://www.instagram.com/api/graphql?w=sync");
  const req = new ctx.Request("/api/x", { method: "POST", body: "a=1" });
  assert.equal(req.url, "https://www.instagram.com/api/x");
  assert.ok(req instanceof Request);
  ctx.importScripts("/static/b.js");
  assert.equal(calls.at(-1), "import https://www.instagram.com/static/b.js");
});

test("hook: boc Worker / SharedWorker cung nguon tren Instagram, loi blob (CSP) -> worker goc", () => {
  const made = [];
  let failBlob = false;
  class SharedWorker { constructor(u, o) { if (failBlob && String(u).startsWith("blob:")) throw new Error("CSP"); made.push([String(u), o]); } }
  const blobs = [];
  const URLx = class extends URL {};
  URLx.createObjectURL = (b) => { blobs.push(b); return "blob:https://www.instagram.com/" + blobs.length; };
  URLx.revokeObjectURL = () => {};
  const window = { fetch: async () => new Response("{}"), SharedWorker, addEventListener() {} };
  vm.runInNewContext(HOOK, { window, document: new EventTarget(), navigator: {}, location: { hostname: IG, pathname: "/direct/inbox/", href: "https://www.instagram.com/direct/inbox/" }, CustomEvent, Response, Request, URLSearchParams, FormData, TextDecoder, TextEncoder, ArrayBuffer, Uint8Array, WeakMap, JSON, Promise, Blob, URL: URLx, setTimeout: () => 0 });
  assert.notEqual(window.SharedWorker, SharedWorker);
  new window.SharedWorker("/static_resources/webworker/init_script/a", { name: "x" });
  assert.match(made[0][0], /^blob:/);
  assert.deepEqual(made[0][1], { name: "x" });
  new window.SharedWorker("https://other.example/w.js");
  assert.equal(made[1][0], "https://other.example/w.js", "khac nguon -> goc");
  failBlob = true;
  new window.SharedWorker("/w.js");
  assert.equal(made[2][0], "/w.js", "CSP chan blob -> goc");
});

test("v1.6: tin nhan IG / FB bat san o hook, bridge, popup, app Android; phien ban 1.6.0", () => {
  assert.match(HOOK, /igDm: true, fbDm: true, dmShield: true/);
  assert.match(read("bridge.js"), /igDm: true, fbDm: true, dmShield: true/);
  assert.match(read("popup.js"), /igDm: true, fbDm: true, dmShield: true/);
  assert.equal(JSON.parse(read("manifest.json")).version, "1.6.0");
  const java = readFileSync(new URL("../../android/app/src/main/java/vn/trongdai/andanh/MainActivity.java", import.meta.url), "utf8");
  assert.match(java, /DEFAULTS = \{true, true, true, true, true, true, true, true, false, true\}/);
});

test("Instagram: khung 'dang nhap' (indicate_activity) bi giu; khung co noi dung tin nhan khong bao gio bi giu", () => {
  const r = rules();
  const typing = JSON.stringify({ payload: JSON.stringify({ action: "indicate_activity", activity_status: 1, thread_id: "1" }) });
  assert.equal(r.wsVerdict(IG, "{\"indicate_activity\":1}", { igDm: true }), "drop");
  assert.equal(r.wsVerdict(IG, typing, { igDm: true }), "drop", "ca khi nam trong chuoi JSON long nhau");
  assert.equal(r.wsVerdict(IG, "{\"indicate_activity\":1,\"text\":\"chao\"}", { igDm: true }), null);
  assert.equal(r.wsVerdict(IG, "{\"indicate_activity\":1}", { igDm: false }), null);
  assert.equal(r.wsVerdict(FB, "{\"indicate_activity\":1}", { fbDm: true }), null, "chi Instagram");
});
