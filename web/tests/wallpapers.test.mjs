import test from "node:test";
import assert from "node:assert/strict";
import { neededWidth, pickRandom, wallpaperById, wallpaperUrl, WALLPAPERS } from "../lib/wallpapers.js";

test("wallpapers: id duy nhat, chi nguon wallpaperaccess.com/full", () => {
  assert.ok(WALLPAPERS.length >= 8);
  assert.equal(new Set(WALLPAPERS.map((w) => w.id)).size, WALLPAPERS.length);
  for (const w of WALLPAPERS) {
    assert.match(w.src, /^https:\/\/wallpaperaccess\.com\/full\/\d+\.(jpg|png)$/);
    assert.ok(!["random", "earth", "none"].includes(w.id));
    assert.equal(wallpaperById(w.id), w);
  }
  assert.equal(wallpaperById("khong-co"), null);
});

test("wallpaperUrl: qua /_next/image, chieu rong hop le cua Next", () => {
  assert.equal(wallpaperUrl("https://wallpaperaccess.com/full/1.jpg", 256, 60), "/_next/image?url=https%3A%2F%2Fwallpaperaccess.com%2Ffull%2F1.jpg&w=256&q=60");
  assert.match(wallpaperUrl("https://x/a.jpg", 1300), /&w=1920&q=75$/);
  assert.match(wallpaperUrl("https://x/a.jpg", 9999), /&w=3840&/);
});

test("neededWidth: phu kin man hinh, DPR toi da 2, dien thoai toi da 2048", () => {
  assert.equal(neededWidth(1920, 1080, 1), 1920);
  assert.equal(neededWidth(1920, 1080, 2), 3840);
  assert.equal(neededWidth(3840, 2160, 3), 3840);
  assert.equal(neededWidth(390, 844, 3), 2048);
});

test("pickRandom: khong lap lai anh vua xem", () => {
  for (let i = 0; i < 50; i += 1) assert.notEqual(pickRandom(WALLPAPERS[0].id).id, WALLPAPERS[0].id);
  assert.equal(pickRandom(null, () => 0).id, WALLPAPERS[0].id);
  assert.ok(pickRandom(null, () => 0.9999));
});

test("next.config: chi cho phep dung anh + kich thuoc trong lib/wallpapers.js", async () => {
  const { createRequire } = await import("node:module");
  const cfg = createRequire(import.meta.url)("../next.config.js");
  const { WIDTHS } = await import("../lib/wallpapers.js");
  assert.deepEqual([...cfg.images.imageSizes, ...cfg.images.deviceSizes].sort((a, b) => a - b), WIDTHS);
  assert.deepEqual(cfg.images.remotePatterns.map((p) => `https://${p.hostname}${p.pathname}`).sort(), WALLPAPERS.map((w) => w.src).sort());
  assert.ok(cfg.images.qualities.includes(60) && cfg.images.qualities.includes(75));
});
