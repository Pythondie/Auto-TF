// Task 57 phan 3: /tarot boc Desktop nhu cac trang tien ich khac; thanh muc Huyen hoc tu cuon muc dang chon vao khung nhin.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("/tarot boc <Desktop> + nut 'Mở dạng cửa sổ' (an trong app Tarot Ơi)", async () => {
  const src = read("app/tarot/page.js");
  assert.match(src, /return <Desktop><TarotContent \/><\/Desktop>;/);
  assert.match(src, /<p className="mt-3" data-ch-hide="tarot">\s*<OpenAppLink app=\{ROUTE\.app\} tab=\{ROUTE\.tab\}/);
  assert.match(src, /data-testid="tarot-open"/);
  const { routeByPath, landingApp } = await import("../lib/app-routes.js");
  assert.deepEqual({ ...routeByPath("/tarot") }, { path: "/tarot", app: "huyenhoc", tab: "tarot" });
  // vao thang /tarot (khong ?app=) -> khong tu mo cua so
  assert.equal(landingApp("/tarot", new URLSearchParams("")), null);
});

test("Desktop: app Tarot Ơi khong khoi phuc cua so web, khong mo bang lenh Ctrl K", () => {
  const src = read("app/_desktop/Desktop.js");
  assert.match(src, /if \(isTarotMode\(\)\) return;\s*const landing = !landingApp/);
  assert.match(src, /e\.key === "K"\) && !isTarotMode\(\)\)/);
  // Ctrl K: Desktop nghe tren document (truoc window) + preventDefault; GlobalPalette bo qua -> khong 2 bang lenh chong nhau
  assert.match(src, /document\.addEventListener\("keydown", onKey\)/);
  assert.match(read("app/_components/GlobalPalette.js"), /if \(e\.defaultPrevented\) return;/);
  // StoreGuard giu tieu de = ten app -> Desktop khong duoc ghi de (2 observer ghi qua lai = treo trang)
  assert.match(src, /if \(!w \|\| isTarotMode\(\)\) return;/);
  assert.match(src, /if \(!mounted \|\| !b \|\| isTarotMode\(\)\) return;/);
});

test("Segmented: cuon ngang muc dang chon vao khung nhin, khong cuon trang, ton trong giam chuyen dong", () => {
  const src = read("app/_apps/huyen-ui.js");
  const seg = src.slice(src.indexOf("export function Segmented"), src.indexOf("export function Segmented") + 2200);
  assert.match(seg, /<div ref=\{boxRef\} role="radiogroup"/);
  assert.match(seg, /querySelector\('\[aria-checked="true"\]'\)/);
  assert.match(seg, /box\.scrollTo\(\{ left:/);
  assert.doesNotMatch(seg, /scrollIntoView/, "scrollIntoView cuon ca trang theo chieu doc");
  assert.match(seg, /prefers-reduced-motion: reduce/);
  assert.match(seg, /\}, \[value\]\);/);
});
