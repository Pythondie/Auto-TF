// App Android "Ẩn danh" (android/): kiem tra phan chay duoc trong Node (app.js + hook.js nhu ung dung nap vao trang),
// tinh nhat quan voi tien ich may tinh (cung cong tac, cung danh sach chan), quyen toi thieu, khong luu dau vet.
// Build + ky APK that duoc kiem tra o GitHub Actions (.github/actions/apk: apksigner verify, aapt2, cmp hook.js).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { apkRelease, colonHex, formatBytes, APK_URL } from "../lib/apk-release.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const HOOK = read("../extension/an-danh/hook.js");
const APP = read("../../android/app/src/main/assets/app.js");
const JAVA = read("../../android/app/src/main/java/vn/trongdai/andanh/MainActivity.java");
const MANIFEST = read("../../android/app/src/main/AndroidManifest.xml");
const GRADLE = read("../../android/app/build.gradle");
const APK = JSON.parse(read("../lib/apk.json"));
const TRACKERS = JSON.parse(read("../extension/an-danh/trackers.json"));
const NEXT_CONFIG = read("../next.config.js");

const IG_SEEN = "fb_api_req_friendly_name=PolarisStoriesV3SeenMutation&variables=%7B%22viewSeenAt%22%3A1%7D";

/** Chay hook.js + app.js giong het MainActivity.script(): noi chuoi, thay __TD_CFG__ bang JSON cai dat. */
function appPage(hostname, cfg) {
  const sent = [];
  const shown = [];
  const timers = [];
  const document = new EventTarget();
  document.createElement = () => {
    const el = { style: {}, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, remove() { el.gone = true; } };
    return el;
  };
  document.body = { appendChild: (el) => shown.push(el) };
  document.documentElement = document.body;
  const window = { fetch: async (input, init) => { sent.push({ input, init }); return new Response("{}"); }, XMLHttpRequest: class {} };
  let now = 5_000_000;
  const ctx = {
    window, document, navigator: {}, location: { hostname }, CustomEvent, Event, Response, Request, URLSearchParams, FormData,
    TextDecoder, ArrayBuffer, WeakMap, JSON, Promise, requestAnimationFrame: (f) => f(),
    setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; },
    Date: { now: () => now },
  };
  vm.runInNewContext(HOOK + "\n;\n" + APP.replace("__TD_CFG__", JSON.stringify(cfg)), ctx);
  return { window, document, sent, shown, timers, tick: (ms) => { now += ms; } };
}

const ON = { igStory: true, fbStory: true, ttStory: true, ttStats: true, igDm: true, fbDm: true, guardReact: true, cleanLinks: true, blockTrackers: false, toast: true, ttBgPlay: false, ttAudio: false };

test("app Android: hook.js + app.js chan bao 'da xem' story Instagram va hien thong bao vai giay", async () => {
  const p = appPage("www.instagram.com", ON);
  await p.window.fetch("https://www.instagram.com/api/graphql", { method: "POST", body: IG_SEEN });
  assert.equal(p.sent.length, 0, "yeu cau bao da xem khong duoc gui");
  assert.equal(p.shown.length, 1);
  assert.match(p.shown[0].textContent, /story Instagram/);
  assert.equal(p.shown[0].attrs.role, "status");
  assert.ok(p.timers.some((t) => t.ms === 3000), "tu bien mat sau 3 giay");
  await p.window.fetch("https://www.instagram.com/api/graphql", { method: "POST", body: IG_SEEN });
  assert.equal(p.shown.length, 1, "1 story gui vai lan -> khong hien don");
  await p.window.fetch("https://www.instagram.com/api/graphql", { method: "POST", body: "fb_api_req_friendly_name=PolarisFeedQuery" });
  assert.equal(p.sent.length, 1, "yeu cau khac di qua nguyen ven");
});

test("app Android: tat story Instagram trong cai dat -> gui binh thuong; tat thong bao -> van chan nhung khong hien", async () => {
  const off = appPage("www.instagram.com", { ...ON, igStory: false });
  await off.window.fetch("https://www.instagram.com/api/graphql", { method: "POST", body: IG_SEEN });
  assert.equal(off.sent.length, 1);
  assert.equal(off.shown.length, 0);

  const quiet = appPage("www.instagram.com", { ...ON, toast: false });
  await quiet.window.fetch("https://www.instagram.com/api/graphql", { method: "POST", body: IG_SEEN });
  assert.equal(quiet.sent.length, 0, "van chan");
  assert.equal(quiet.shown.length, 0, "khong hien thong bao");
});

test("app Android: tin nhan / thong ke TikTok chan AM THAM (khong thong bao); story TikTok co thong bao", async () => {
  const fb = appPage("www.facebook.com", ON);
  const blocked = [];
  fb.document.addEventListener("tdandanh:blocked", (e) => blocked.push(e.detail));
  await fb.window.fetch("https://www.facebook.com/api/graphql/", { method: "POST", body: "fb_api_req_friendly_name=MarkThreadAsReadMutation" });
  assert.deepEqual(blocked, ["fb-msg"]);
  assert.equal(fb.shown.length, 0);

  const tt = appPage("www.tiktok.com", ON);
  await tt.window.fetch("https://www.tiktok.com/api/item/stats/", { method: "POST", body: "x=1" });
  assert.equal(tt.shown.length, 0, "thong ke luot xem -> am tham");
  await tt.window.fetch("/api/story/view/?aid=1988", { method: "POST", body: "" });
  assert.equal(tt.shown.length, 1);
  assert.match(tt.shown[0].textContent, /story TikTok/);
  assert.equal(tt.sent.length, 0);
});

test("app Android: 'Tam tat' (moi cong tac an danh = false) -> khong chan gi", async () => {
  const off = Object.fromEntries(Object.entries(ON).map(([k, v]) => [k, k === "toast" ? v : false]));
  const p = appPage("www.instagram.com", off);
  await p.window.fetch("https://www.instagram.com/api/graphql", { method: "POST", body: IG_SEEN });
  assert.equal(p.sent.length, 1);
  assert.equal(p.shown.length, 0);
});

// ------------------------------------------------------------------ nhat quan voi tien ich + quyen rieng tu

function javaArray(name) {
  const m = JAVA.match(new RegExp(`${name}\\s*=\\s*\\{([\\s\\S]*?)\\};`));
  assert.ok(m, `khong thay mang ${name}`);
  return m[1];
}

test("app Android: cong tac dung ten khoa cua tien ich, mac dinh giong tien ich, du nhan", () => {
  const keys = [...javaArray("KEYS").matchAll(/"([A-Za-z]+)"/g)].map((m) => m[1]);
  const defaults = javaArray("DEFAULTS").split(",").map((s) => s.trim() === "true");
  const labels = [...javaArray("LABELS").matchAll(/"((?:[^"\\]|\\.)*)"/g)];
  assert.deepEqual(keys, ["igStory", "fbStory", "ttStory", "ttStats", "igDm", "fbDm", "guardReact", "cleanLinks", "blockTrackers", "toast"]);
  assert.equal(defaults.length, keys.length);
  assert.equal(labels.length, keys.length);
  const popup = read("../extension/an-danh/popup.js");
  for (const [i, k] of keys.entries()) {
    const m = popup.match(new RegExp(`\\b${k}:\\s*(true|false)`));
    assert.ok(m, `popup.js khong co ${k}`);
    assert.equal(defaults[i], m[1] === "true", `mac dinh ${k} khac tien ich`);
  }
});

test("app Android: chi xin quyen Internet, khong sao luu, khong http, khong cau noi JS", () => {
  const perms = [...MANIFEST.matchAll(/uses-permission[^>]*android:name="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(perms, ["android.permission.INTERNET"]);
  assert.match(MANIFEST, /android:allowBackup="false"/);
  assert.match(MANIFEST, /android:usesCleartextTraffic="false"/);
  assert.doesNotMatch(JAVA, /addJavascriptInterface|setAllowUniversalAccessFromFileURLs|setAllowFileAccessFromFileURLs/);
  assert.match(JAVA, /setWebContentsDebuggingEnabled\(false\)/);
});

test("app Android: khong luu dau vet – chi ghi cong tac bat / tat, khong bo dem, khong lich su", () => {
  assert.doesNotMatch(JAVA, /putInt|putLong|putFloat|putString|FileOutputStream|openFileOutput|SQLite|Room|Log\.[dviwe]\(/);
  const puts = [...JAVA.matchAll(/putBoolean\(([^,]+),/g)].map((m) => m[1].trim());
  assert.deepEqual(puts.sort(), ["\"paused\"", "KEYS[i]"]);
  assert.doesNotMatch(APP, /localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest|sendBeacon/);
});

test("app Android: chan theo doi bang dung cac dia chi trong trackers.json cua tien ich", () => {
  const conds = JSON.stringify(TRACKERS.map((r) => r.condition));
  for (const needle of ["tiktokv", "analytics.tiktok.com", "ajax/bz", "ajax/bnzai", "instagram.com/logging/", "logging_client_events"]) {
    assert.ok(conds.includes(needle), `trackers.json khong con ${needle}`);
  }
  assert.match(JAVA, /\(\?:mcs\|mon\|log\)\[a-z0-9-\]\*\\\\\.tiktokv\\\\\.com/);
  assert.match(JAVA, /analytics\\\\\.tiktok\\\\\.com/);
  for (const s of ["/ajax/bz", "/ajax/bnzai", "/logging/", "/logging_client_events"]) assert.ok(JAVA.includes(`"${s}"`), s);
});

test("app Android: hook.js lay thang tu tien ich (1 ma nguon), phien ban doc tu lib/apk.json", () => {
  assert.match(GRADLE, /extension\/an-danh\/hook\.js/);
  assert.match(GRADLE, /web\/lib\/apk\.json/);
  assert.equal(APP.split("__TD_CFG__").length, 2, "dung 1 cho chen cai dat");
  assert.ok(Number.isInteger(APK.versionCode) && APK.versionCode > 0);
  assert.match(APK.versionName, /^\d+\.\d+\.\d+$/);
  assert.match(APK.file, /^[A-Za-z0-9._-]+\.apk$/);
  assert.equal(APK_URL, `/tai-ve/${APK.file}`);
  assert.ok(NEXT_CONFIG.includes("application/vnd.android.package-archive"));
});

test("apkRelease: chi coi la da phat hanh khi co SHA-256 hop le; dinh dang dung luong / van tay", () => {
  assert.equal(apkRelease({}), null);
  assert.equal(apkRelease({ APK_SHA256: "abc" }), null);
  const sha = "a".repeat(64);
  const r = apkRelease({ APK_SHA256: sha.toUpperCase(), APK_CERT_SHA256: "b".repeat(64), APK_BYTES: "61440" });
  assert.equal(r.sha256, sha);
  assert.equal(r.cert, "b".repeat(64));
  assert.equal(r.bytes, 61440);
  assert.equal(r.url, APK_URL);
  assert.equal(apkRelease({ APK_SHA256: sha, APK_CERT_SHA256: "x", APK_BYTES: "-1" }).cert, "");
  assert.equal(apkRelease({ APK_SHA256: sha, APK_BYTES: "nope" }).bytes, 0);
  assert.equal(formatBytes(61440), "60 KB");
  assert.equal(formatBytes(1572864), "1,5 MB");
  assert.equal(formatBytes(0), "");
  assert.equal(colonHex("0a1b"), "0A:1B");
});

test("ten san pham: tien ich + app Android deu la Diejj134; chung chi ky KHONG doi (doi = ban cu khong cap nhat duoc)", () => {
  const ext = JSON.parse(read("../extension/an-danh/manifest.json"));
  assert.equal(ext.name, "Diejj134");
  assert.equal(ext.action.default_title, "Diejj134");
  assert.match(read("../../android/app/src/main/res/values/strings.xml"), /<string name="app_name">Diejj134<\/string>/);
  assert.match(read("../extension/an-danh/bridge.js"), /🕵️ Diejj134: đã chặn/);
  assert.match(APP, /🕵️ Diejj134: đã chặn/);
  assert.match(GRADLE, /applicationId "vn\.trongdai\.andanh"/, "ma goi giu nguyen");
  const keygen = read("../../android/tools/keygen.py");
  assert.ok(keygen.includes('"An danh - Website cua Trong Dai"') && keygen.includes("serial_number(1)"), "ten / serial chung chi giu nguyen");
});
