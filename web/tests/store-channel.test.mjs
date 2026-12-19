// Kiem thu "ban cua hang" (lib/store-channel): danh sach an, nhan biet lien ket, script <head> (chay trong vm voi
// document / location / sessionStorage gia), CSS phu du moi trang / ung dung bi an, manifest cua hang, app Android.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ch = await import("../lib/store-channel.js");
const registry = readFileSync(new URL("../app/_apps/registry.js", import.meta.url), "utf8");
const APPS_IDS = [...registry.matchAll(/^\s+id: "([a-z]+)",/gm)].map((m) => m[1]);

test("app bi an deu ton tai trong registry (khong go nham ten)", () => {
  for (const id of ch.STORE_HIDDEN_APPS) assert.ok(APPS_IDS.includes(id), id);
  for (const keep of ["huyenhoc", "tienich", "notes", "pomodoro", "calculator"]) assert.equal(ch.isStoreHiddenApp(keep), false, keep);
});

test("trang bi an ton tai that trong app/ (tru /pricing la chuyen huong cu)", async () => {
  const { existsSync } = await import("node:fs");
  for (const p of ch.STORE_HIDDEN_PATHS) {
    if (p === "/pricing") continue;
    assert.ok(existsSync(new URL(`../app${p}`, import.meta.url)), p);
  }
});

test("isStoreHiddenPath: tien to dung ranh gioi", () => {
  assert.equal(ch.isStoreHiddenPath("/arcade"), true);
  assert.equal(ch.isStoreHiddenPath("/arcade/play"), true);
  assert.equal(ch.isStoreHiddenPath("/tai-ve/an-danh-trongdai.apk"), true);
  assert.equal(ch.isStoreHiddenPath("/arcadex"), false);
  assert.equal(ch.isStoreHiddenPath("/tai-chinh"), false);
  assert.equal(ch.isStoreHiddenPath("/gia-vang"), false);
  assert.equal(ch.isStoreHiddenPath("/"), false);
});

test("isStoreHiddenHref: tuong doi, tuyet doi cung origin, deep link ?app=; origin khac -> khong chan", () => {
  const o = "https://diejj.vercel.app";
  assert.equal(ch.isStoreHiddenHref("/an-danh", o), true);
  assert.equal(ch.isStoreHiddenHref("https://diejj.vercel.app/quyen-gop#qr", o), true);
  assert.equal(ch.isStoreHiddenHref("/?app=social&tab=x", o), true);
  assert.equal(ch.isStoreHiddenHref("/?app=tienich&tab=vang", o), false);
  assert.equal(ch.isStoreHiddenHref("https://example.com/an-danh", o), false);
  assert.equal(ch.isStoreHiddenHref("/gia-vang", o), false);
  assert.equal(ch.isStoreHiddenHref("javascript:alert(1)", o), false);
  assert.equal(ch.isStoreHiddenHref("", o), false);
});

function runScript({ search = "", pathname = "/", referrer = "", session = {} } = {}) {
  const attrs = {};
  const store = { ...session };
  const replaced = [];
  const ctx = {
    document: { documentElement: { setAttribute: (k, v) => { attrs[k] = v; } }, referrer },
    location: { search, pathname, replace: (u) => replaced.push(u) },
    sessionStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    URLSearchParams,
  };
  ctx.window = ctx;
  vm.runInNewContext(ch.STORE_CHANNEL_SCRIPT, ctx);
  return { attrs, store, replaced };
}

test("script <head>: ?ch=store -> danh dau phien + data-ch; khong co -> khong lam gi", () => {
  const a = runScript({ search: "?ch=store" });
  assert.equal(a.attrs["data-ch"], "store");
  assert.equal(a.store[ch.STORE_SESSION_KEY], "store");
  assert.deepEqual(a.replaced, []);
  const b = runScript({ search: "?ch=web" });
  assert.equal(b.attrs["data-ch"], undefined);
  assert.deepEqual(b.store, {});
});

test("script <head>: referrer TWA, phien da danh dau; trang / app bi an -> ve sanh", () => {
  assert.equal(runScript({ referrer: `android-app://${ch.STORE_PACKAGE}/` }).attrs["data-ch"], "store");
  assert.equal(runScript({ referrer: "android-app://com.khac/" }).attrs["data-ch"], undefined);
  const s = { [ch.STORE_SESSION_KEY]: "store" };
  assert.deepEqual(runScript({ pathname: "/arcade/play", session: s }).replaced, ["/"]);
  assert.deepEqual(runScript({ search: "?app=cinema", session: s }).replaced, ["/"]);
  assert.deepEqual(runScript({ pathname: "/gia-vang", session: s }).replaced, []);
  // Ngoai ban cua hang: vao /arcade binh thuong
  assert.deepEqual(runScript({ pathname: "/arcade" }).replaced, []);
});

test("CSS: chi ap dung khi html[data-ch=store]; phu moi trang, ung dung, [data-store-hide]", () => {
  const css = ch.STORE_HIDE_CSS;
  assert.ok(css.startsWith('html[data-ch="store"] :is('));
  assert.ok(css.endsWith(`html:not([data-ch="store"]) [data-store-only]{display:none!important}`));
  assert.ok(css.includes("[data-store-hide]"));
  for (const p of ch.STORE_HIDDEN_PATHS) assert.ok(css.includes(`a[href="${p}"]`) && css.includes(`a[href^="${p}/"]`), p);
  for (const id of ch.STORE_HIDDEN_APPS) assert.ok(css.includes(`a[href$="app=${id}"]`) && css.includes(`desktop-icon-${id}`), id);
  assert.ok(!/[<>]/.test(css), "khong co ky tu dong the style");
});

test("store.webmanifest: start_url / shortcut deu mang ?ch=store, id rieng, icon co san", async () => {
  const { existsSync } = await import("node:fs");
  const m = JSON.parse(readFileSync(new URL("../public/store.webmanifest", import.meta.url), "utf8"));
  assert.equal(m.start_url, ch.STORE_START_URL);
  assert.notEqual(m.id, "/");
  assert.equal(m.short_name, "Diejj134");
  for (const s of m.shortcuts) assert.match(s.url, /[?&]ch=store(&|$)/, s.name);
  for (const i of m.icons) assert.ok(existsSync(new URL(`../public${i.src}`, import.meta.url)), i.src);
  assert.ok(m.icons.some((i) => i.sizes === "512x512" && i.purpose === "maskable"));
});

test("app Android (TWA): dung ten goi, dia chi khoi dong ?ch=store, khong xin quyen", () => {
  const gradle = readFileSync(new URL("../../android-store/app/build.gradle", import.meta.url), "utf8");
  const strings = readFileSync(new URL("../../android-store/app/src/main/res/values/strings.xml", import.meta.url), "utf8");
  const manifest = readFileSync(new URL("../../android-store/app/src/main/AndroidManifest.xml", import.meta.url), "utf8");
  assert.ok(gradle.includes(`applicationId "${ch.STORE_PACKAGE}"`));
  assert.ok(strings.includes(`https://diejj.vercel.app${ch.STORE_START_URL}`));
  assert.ok(!manifest.includes("uses-permission"));
});

test("assetlinks.json: JSON hop le; moi muc tro dung goi + van tay SHA-256", () => {
  const list = JSON.parse(readFileSync(new URL("../public/.well-known/assetlinks.json", import.meta.url), "utf8"));
  assert.ok(Array.isArray(list));
  for (const s of list) {
    assert.deepEqual(s.relation, ["delegate_permission/common.handle_all_urls"]);
    assert.equal(s.target.namespace, "android_app");
    assert.equal(s.target.package_name, ch.STORE_PACKAGE);
    for (const f of s.target.sha256_cert_fingerprints) assert.match(f, /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
  }
});
