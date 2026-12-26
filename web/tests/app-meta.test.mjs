// Deep link /?app=<id>[&tab=]: tieu de / mo ta rieng (het trung tieu de trang chu), khop registry, app la -> null.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { appMeta, APP_META_IDS } = await import("../lib/app-meta.js");
const { GUIDES } = await import("../lib/guides.js");

test("app-meta: moi ung dung trong registry deu co meta (khong thieu, khong thua)", () => {
  const src = readFileSync(new URL("../app/_apps/registry.js", import.meta.url), "utf8");
  const ids = [...src.matchAll(/^\s{4}id: "([a-z]+)"/gm)].map((m) => m[1]).sort();
  assert.ok(ids.length >= 10);
  assert.deepEqual([...APP_META_IDS].sort(), ids);
});

test("app-meta: tab rieng, app khong tab, app / tab la, mang tham so", () => {
  assert.equal(appMeta({ app: "tienich", tab: "vang" }).name, "Giá vàng hôm nay");
  assert.equal(appMeta({ app: "huyenhoc", tab: "quesang" }).name, "Quẻ sáng");
  assert.equal(appMeta({ app: "huyenhoc", tab: "nhatky" }).name, "Nhật ký xem bói");
  assert.equal(appMeta({ app: "aiwrite" }).name, "AI Viết");
  assert.equal(appMeta({ app: "tienich", tab: "khongco" }).name, "Giá vàng · Tỷ giá · Đổi đơn vị");
  assert.equal(appMeta({ app: ["notes", "x"] }).name, "Ghi chú & Việc cần làm");
  assert.equal(appMeta({ app: "khongco" }), null);
  assert.equal(appMeta({ app: "toString" }), null);
  assert.equal(appMeta({ app: "constructor" }), null);
  assert.equal(appMeta({}), null);
  assert.equal(appMeta(undefined), null);
});

test("app-meta: deep link cua trang huong dan co meta; ten / mo ta khong trung nhau", () => {
  for (const g of GUIDES) assert.ok(appMeta({ app: g.app, tab: g.tab }), g.path);
  const metas = [];
  for (const id of APP_META_IDS) {
    metas.push(appMeta({ app: id }));
    for (const tab of ["quesang", "nhatky", "ngaytot", "tuvi", "tarot", "kinhdich", "hoptuoi", "giaimong", "vang", "tygia", "donvi"]) {
      const m = appMeta({ app: id, tab });
      if (m && m.name !== appMeta({ app: id }).name) metas.push(m);
    }
  }
  assert.equal(new Set(metas.map((m) => m.name)).size, metas.length);
  assert.equal(new Set(metas.map((m) => m.desc)).size, metas.length);
  for (const m of metas) assert.ok(m.desc.length >= 30 && m.desc.length <= 160, m.name);
});
