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
  assert.ok(css.includes(`html:not([data-ch="store"]) [data-store-only]{display:none!important}`));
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
  for (const c of Object.values(ch.CHANNELS)) assert.ok(gradle.includes(`applicationId "${c.package}"`), c.package);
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
    assert.ok(Object.values(ch.CHANNELS).some((c) => c.package === s.target.package_name), s.target.package_name);
    for (const f of s.target.sha256_cert_fingerprints) assert.match(f, /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
  }
});

// ------------------------------------------------------------------ App "Tarot Oi" (kenh ?ch=tarot)
test("tarot: danh sach cho phep - trang ton tai, tien to dung ranh gioi", async () => {
  const { existsSync } = await import("node:fs");
  for (const p of ch.TAROT_ALLOWED_PATHS) assert.ok(existsSync(new URL(`../app${p}/page.js`, import.meta.url)), p);
  assert.equal(ch.isTarotAllowedPath("/tarot"), true);
  assert.equal(ch.isTarotAllowedPath("/dieu-khoan"), true);
  assert.equal(ch.isTarotAllowedPath("/"), false);
  assert.equal(ch.isTarotAllowedPath("/tarotx"), false);
  assert.equal(ch.isTarotAllowedPath("/gia-vang"), false);
  assert.equal(ch.TAROT_START_URL, "/tarot?ch=tarot");
});

test("tarot: isTarotBlockedHref - neo / query cung trang khong chan; trang khac, ?app= chan; origin khac bo qua", () => {
  const base = "https://diejj.vercel.app/tarot?ch=tarot";
  assert.equal(ch.isTarotBlockedHref("#y-nghia", base), false);
  assert.equal(ch.isTarotBlockedHref("/tarot#rut-bai", base), false);
  assert.equal(ch.isTarotBlockedHref("/chinh-sach-bao-mat", base), false);
  assert.equal(ch.isTarotBlockedHref("/", base), true);
  assert.equal(ch.isTarotBlockedHref("/?app=huyenhoc", base), true);
  assert.equal(ch.isTarotBlockedHref("/tai-khoan", base), true);
  assert.equal(ch.isTarotBlockedHref("https://diejj.vercel.app/an-danh", base), true);
  assert.equal(ch.isTarotBlockedHref("https://example.com/", base), false);
});

test("tarot: script <head> - ?ch=tarot / referrer TWA danh dau phien; trang ngoai danh sach -> ve /tarot", () => {
  const a = runScript({ search: "?ch=tarot", pathname: "/tarot" });
  assert.equal(a.attrs["data-ch"], "tarot");
  assert.equal(a.store[ch.STORE_SESSION_KEY], "tarot");
  assert.deepEqual(a.replaced, []);
  assert.equal(runScript({ referrer: `android-app://${ch.TAROT_PACKAGE}`, pathname: "/tarot" }).attrs["data-ch"], "tarot");
  // goi khac ten nhung chung tien to -> khong nhan
  assert.equal(runScript({ referrer: `android-app://${ch.TAROT_PACKAGE}x/` }).attrs["data-ch"], undefined);
  const s = { [ch.STORE_SESSION_KEY]: "tarot" };
  assert.deepEqual(runScript({ pathname: "/", session: s }).replaced, ["/tarot"]);
  assert.deepEqual(runScript({ pathname: "/gia-vang", session: s }).replaced, ["/tarot"]);
  assert.deepEqual(runScript({ pathname: "/dieu-khoan", session: s }).replaced, []);
  // Chuyen kenh bang ?ch= ro rang
  assert.equal(runScript({ search: "?ch=store", session: s }).attrs["data-ch"], "store");
  // Gia tri la -> khong doi phien
  assert.equal(runScript({ search: "?ch=abc", session: s }).store[ch.STORE_SESSION_KEY], "tarot");
});

test("tarot: CSS an lien ket noi bo ngoai danh sach, chua lai trang cho phep + [data-ch-only]", () => {
  const css = ch.STORE_HIDE_CSS;
  assert.ok(css.includes('html[data-ch="tarot"] :is([data-ch-hide~="tarot"],a[href^="/"]:not('));
  for (const p of ch.TAROT_ALLOWED_PATHS) assert.ok(css.includes(`[href="${p}"]`) && css.includes(`[href^="${p}#"]`), p);
  assert.ok(css.includes('html:not([data-ch="tarot"]) [data-ch-only="tarot"]{display:none!important}'));
  assert.ok(!/[<>]/.test(css));
});

test("tarot.webmanifest + app Android flavor tarot: start_url, ten, icon co san", async () => {
  const { existsSync } = await import("node:fs");
  const m = JSON.parse(readFileSync(new URL("../public/tarot.webmanifest", import.meta.url), "utf8"));
  assert.equal(m.start_url, ch.TAROT_START_URL);
  assert.equal(m.short_name, "Tarot Ơi");
  assert.ok(m.name.length <= 30, "ten <= 30 ky tu (gioi han tieu de Google Play)");
  for (const i of m.icons) assert.ok(existsSync(new URL(`../public${i.src}`, import.meta.url)), i.src);
  for (const s of m.shortcuts) assert.ok(s.url.startsWith(ch.TAROT_START_URL), s.name);
  const strings = readFileSync(new URL("../../android-store/app/src/tarot/res/values/strings.xml", import.meta.url), "utf8");
  assert.ok(strings.includes(`https://diejj.vercel.app${ch.TAROT_START_URL}`));
  assert.ok(strings.includes("<string name=\"app_name\">Tarot Ơi</string>"));
  for (const d of ["mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"]) {
    for (const f of ["ic_launcher.png", "ic_launcher_foreground.png"]) {
      assert.ok(existsSync(new URL(`../../android-store/app/src/tarot/res/mipmap-${d}/${f}`, import.meta.url)), `${d}/${f}`);
    }
  }
  const page = readFileSync(new URL("../app/tarot/page.js", import.meta.url), "utf8");
  assert.ok(page.includes('manifest: "/tarot.webmanifest"'));
});

test("android-store: moi @mipmap / @color / @string tham chieu trong res + manifest deu co (main hoac moi flavor)", async () => {
  const { readdirSync, existsSync } = await import("node:fs");
  const root = new URL("../../android-store/app/src/", import.meta.url);
  const sets = readdirSync(root);
  const xml = [];
  const names = { mipmap: new Set(), color: new Set(), string: new Set() };
  const perSet = {};
  for (const set of sets) {
    const res = new URL(`${set}/res/`, root);
    perSet[set] = { mipmap: new Set(), color: new Set(), string: new Set() };
    if (existsSync(new URL(`${set}/AndroidManifest.xml`, root))) xml.push(readFileSync(new URL(`${set}/AndroidManifest.xml`, root), "utf8"));
    if (!existsSync(res)) continue;
    for (const dir of readdirSync(res)) {
      for (const f of readdirSync(new URL(`${dir}/`, res))) {
        const text = f.endsWith(".xml") ? readFileSync(new URL(`${dir}/${f}`, res), "utf8") : "";
        if (dir.startsWith("mipmap")) perSet[set].mipmap.add(f.replace(/\.(png|xml|webp)$/, ""));
        if (dir.startsWith("values")) {
          for (const m of text.matchAll(/<(color|string) name="([a-z_]+)"/g)) perSet[set][m[1]].add(m[2]);
        }
        if (text) xml.push(text);
      }
    }
  }
  for (const k of Object.keys(names)) for (const set of sets) for (const n of perSet[set][k]) names[k].add(n);
  const refs = new Set(xml.flatMap((t) => [...t.matchAll(/@(mipmap|color|string)\/([a-z_]+)/g)].map((m) => `${m[1]}/${m[2]}`)));
  assert.ok(refs.size > 3);
  for (const r of refs) {
    const [type, name] = r.split("/");
    // phai co trong main (flavor nao cung build duoc)
    assert.ok(perSet.main[type].has(name), `thieu ${r} trong src/main/res`);
  }
});

test("next.config: icon + manifest PWA cho phep khac goc (PWABuilder), trang van CORP same-origin", async () => {
  const { createRequire } = await import("node:module");
  const cfg = createRequire(import.meta.url)("../next.config.js");
  const rules = await cfg.headers();
  const { pathToRegexp } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp");
  const cross = rules.find((r) => r.headers.some((h) => h.key === "Cross-Origin-Resource-Policy" && h.value === "cross-origin"));
  assert.ok(cross, "co luat CORP cross-origin");
  assert.ok(cross.headers.some((h) => h.key === "Access-Control-Allow-Origin" && h.value === "*"));
  // khai bao sau luat chung "/:path*" (Next: luat sau ghi de cung khoa)
  assert.ok(rules.indexOf(cross) > rules.findIndex((r) => r.source === "/:path*"));
  const re = pathToRegexp(cross.source);
  for (const ok of ["/icons/tarot-512.png", "/icons/icon-192.png", "/screenshots/tarot-1.webp", "/tarot.webmanifest", "/store.webmanifest", "/manifest.webmanifest"]) assert.ok(re.test(ok), ok);
  for (const no of ["/", "/tarot", "/api/tarot", "/icons/../x", "/tarot.webmanifest.js", "/x/tarot.webmanifest"]) assert.equal(re.test(no), false, no);
});

test("manifest cua hang: screenshots tro toi file co that, dung kich thuoc khai bao", async () => {
  for (const f of ["tarot.webmanifest", "store.webmanifest"]) {
    const m = JSON.parse(readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8"));
    assert.ok(m.screenshots?.some((s) => s.form_factor === "narrow"), `${f}: co anh doc`);
    for (const s of m.screenshots) {
      const buf = readFileSync(new URL(`../public${s.src}`, import.meta.url));
      assert.equal(buf.toString("ascii", 8, 12), "WEBP", s.src);
      // VP8 (lossy): rong / cao 14 bit tai byte 26..29
      const [w, h] = [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
      assert.equal(`${w}x${h}`, s.sizes, s.src);
      assert.ok(s.label?.length > 3);
    }
  }
});
