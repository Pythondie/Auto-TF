// P0-2: tai lai trang chi khoi phuc cua so dang dung; man hinh nho gioi han so cua so.
import { test } from "node:test";
import assert from "node:assert/strict";
import { enforceLimit, restoreWindows, windowLimit } from "../lib/desktop-windows.js";

const w = (app, z, extra = {}) => ({ app, z, x: 10, y: 20, minimized: false, maximized: false, mini: false, ...extra });

test("restoreWindows: chi giu cua so tren cung khong thu gon", () => {
  const saved = [w("notes", 3), w("tienich", 5, { minimized: true }), w("huyenhoc", 4, { maximized: true })];
  const out = restoreWindows(saved);
  assert.equal(out.length, 1);
  assert.equal(out[0].app, "huyenhoc");
  assert.equal(out[0].maximized, true);
  assert.equal(out[0].payload, null);
});

test("restoreWindows: du lieu hong / chi co cua so thu gon / app da go -> man hinh sach", () => {
  assert.deepEqual(restoreWindows(null), []);
  assert.deepEqual(restoreWindows("x"), []);
  assert.deepEqual(restoreWindows([w("notes", 1, { minimized: true })]), []);
  assert.deepEqual(restoreWindows([w("gone", 9)], (id) => id !== "gone"), []);
  assert.deepEqual(restoreWindows([null, { z: 2 }]), []);
});

test("restoreWindows minimized: vao thang Sanh -> cua so cu nam thu gon (nut Cua so), khong che trang chu", () => {
  const saved = [w("notes", 3), w("tienich", 5, { maximized: true })];
  const out = restoreWindows(saved, () => true, { minimized: true });
  assert.equal(out.length, 1);
  assert.equal(out[0].app, "tienich");
  assert.equal(out[0].minimized, true);
  assert.equal(out[0].maximized, true); // mo lai tu nut Cua so -> dung kich thuoc cu
  assert.equal(restoreWindows(saved)[0].minimized, false); // trang khac (/gia-vang...) giu hanh vi cu
  assert.deepEqual(restoreWindows([w("notes", 1, { minimized: true })], () => true, { minimized: true }), []);
});

test("Desktop: vao thang trang (\"/\" hoac trang tuyen /gia-vang...) khong ?app= -> thu gon, khong tu mo cua so", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../app/_desktop/Desktop.js", import.meta.url), "utf8");
  assert.match(src, /const landing = !landingApp\(window\.location\.pathname, new URLSearchParams\(window\.location\.search\)\);/);
  assert.match(src, /restoreWindows\(readStore\("desktop\.windows", \[\]\), \(id\) => Boolean\(findApp\(id\)\), \{ minimized: landing \}\)/);
  // Deep link luc tai: chi ?app= (Task 57) - duong dan dep khong tu mo cua so che noi dung SEO
  assert.match(src, /const target = landingApp\(url\.pathname, url\.searchParams\);/);
  assert.doesNotMatch(src, /const target = appFromLocation\(url\.pathname/);
  // Back ve dung trang luc tai -> thu gon het (tra lai trang SEO)
  assert.match(src, /const atBase = loc\.pathname === base\.current\?\.path && !landingApp\(loc\.pathname, loc\.search\);/);
});

test("windowLimit theo chieu rong", () => {
  assert.equal(windowLimit(360), 2);
  assert.equal(windowLimit(768), 3);
  assert.equal(windowLimit(1081), 6);
  assert.equal(windowLimit(1920), 6);
});

test("enforceLimit: bo cua so lau khong dung nhat, giu cua so vua mo", () => {
  const list = [w("a", 1), w("b", 3), w("c", 2), w("new", 4)];
  assert.deepEqual(enforceLimit(list, 2, "new").map((x) => x.app), ["b", "new"]);
  // cua so giu lai co z thap van khong bi bo
  assert.deepEqual(enforceLimit([w("keep", 1), w("x", 5), w("y", 6)], 2, "keep").map((x) => x.app), ["keep", "y"]);
  // duoi gioi han: tra nguyen mang
  const small = [w("a", 1)];
  assert.equal(enforceLimit(small, 2, "a"), small);
});

test("AppWindow: cua so mount o dang thu gon khong tu focus (focus -> focusApp -> bung ra che Sanh)", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../app/_desktop/AppWindow.js", import.meta.url), "utf8");
  assert.match(src, /const mountedMinimized = useRef\(win\.minimized\);/);
  assert.match(src, /const t = mountedMinimized\.current \? 0 : setTimeout\(/);
});
