// Dong goi Microsoft Store qua dich vu PWABuilder: body request dung dinh dang, kiem tra thong so Partner Center
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildOptions, bestIcon, TEST_PUBLISHER, APPS } from "../scripts/msstore-package.mjs";

const manifest = (f) => JSON.parse(readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8"));
const site = "https://diejj.vercel.app";

test("goi thu: bo trong Partner Center -> publisher mac dinh cua PWABuilder, icon 512 any", () => {
  const { test: isTest, options } = buildOptions({ site, app: "tarot", manifest: manifest("tarot.webmanifest") });
  assert.equal(isTest, true);
  assert.deepEqual(options.publisher, TEST_PUBLISHER);
  assert.equal(options.packageId, APPS.tarot.testId);
  assert.equal(options.name, "Tarot Ơi");
  assert.equal(options.url, `${site}/tarot?ch=tarot`);
  assert.equal(options.manifestUrl, `${site}/tarot.webmanifest`);
  assert.equal(options.images.baseImage, `${site}/icons/tarot-512.png`);
  assert.equal(options.classicPackage.url, options.url);
  assert.equal(options.resourceLanguage, "vi");
});

test("goi that: dung 3 gia tri Partner Center; thieu / sai -> loi", () => {
  const m = manifest("store.webmanifest");
  const ok = buildOptions({ site, app: "diejj134", manifest: m, packageId: "12345Diejj134.Diejj134", publisherId: "CN=ABCD1234-5678-90EF-ABCD-1234567890AB", publisherName: "Diejj134", version: "1.0.2" });
  assert.equal(ok.test, false);
  assert.equal(ok.options.publisher.commonName, "CN=ABCD1234-5678-90EF-ABCD-1234567890AB");
  assert.equal(ok.options.version, "1.0.2");
  assert.equal(ok.options.url, `${site}/?ch=store`);
  const named = buildOptions({ site, app: "tarot", manifest: manifest("tarot.webmanifest"), displayName: " TAROT: why so serious " });
  assert.equal(named.options.name, "TAROT: why so serious");
  assert.throws(() => buildOptions({ site, app: "tarot", manifest: m, displayName: "x".repeat(256) }), /APP_NAME/);
  assert.throws(() => buildOptions({ site, app: "diejj134", manifest: m, packageId: "12345Diejj134.Diejj134" }), /3 gia tri/);
  assert.throws(() => buildOptions({ site, app: "diejj134", manifest: m, packageId: "x y", publisherId: "CN=abc", publisherName: "D" }), /PACKAGE_ID/);
  assert.throws(() => buildOptions({ site, app: "diejj134", manifest: m, packageId: "A.B.C", publisherId: "abc", publisherName: "D" }), /CN=/);
  assert.throws(() => buildOptions({ site, app: "diejj134", manifest: m, packageId: "A.B.C", publisherId: "CN=abc", publisherName: "D", version: "1.0.1.5" }), /VERSION/);
  assert.throws(() => buildOptions({ site: "http://x", app: "tarot", manifest: m }), /https/);
  assert.throws(() => buildOptions({ site, app: "game", manifest: m }), /APP/);
});

test("bestIcon: bo maskable, chon lon nhat", () => {
  assert.equal(bestIcon([{ src: "a", sizes: "192x192" }, { src: "m", sizes: "1024x1024", purpose: "maskable" }, { src: "b", sizes: "512x512", purpose: "any" }]).src, "b");
  assert.equal(bestIcon([]), null);
});

test("workflow: thong so nguoi dung di qua env (khong noi suy ${{ }} trong run)", () => {
  const wf = readFileSync(new URL("../../.github/workflows/msstore-package.yml", import.meta.url), "utf8");
  for (const line of wf.split("\n").filter((l) => /^\s*run:/.test(l))) assert.doesNotMatch(line, /\$\{\{/);
  assert.match(wf, /persist-credentials: false/);
  assert.match(wf, /permissions:\n  contents: read/);
});
