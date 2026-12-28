// Task 53 (Scrolltide): mach ke chuyen "Một ngày trên Sảnh" - du lieu that (lib/home-story), chuyen dong CSS
// scroll-driven + fallback IntersectionObserver, ton trong giam chuyen dong / tat JS / may yeu, CTA khong spam.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const { homeStory } = await import("../lib/home-story.js");
const { morningReading, vnDate } = await import("../lib/morning.js");
const { SPREADS } = await import("../lib/tarot.js");

const STORY = read("app/_desktop/HomeStory.js");
const CSS = read("app/scrolltide.css");
const CSS_RULES = CSS.replace(/\/\*[\s\S]*?\*\//g, "");
const HOME = read("app/_desktop/HomeScreen.js");

test("homeStory: dung la Quẻ sáng chung + lich ngay cua hom nay (gio VN), khong co so gia", () => {
  const now = Date.UTC(2026, 11, 27, 18, 30); // 01:30 ngay 28/12 gio VN
  const s = homeStory({ now, writeFree: 10 });
  const r = morningReading(vnDate(now));
  assert.equal(s.date, "28/12");
  assert.equal(s.card.name, r.card.name);
  assert.equal(s.card.reversed, r.card.reversed);
  assert.deepEqual(s.card.keywords, r.card.keywords);
  assert.match(s.card.img, /^\/tarot\/cards\/.+\.webp$/);
  assert.equal(s.day.canChi, r.day.canChi);
  assert.equal(s.weekday, r.day.solar.weekday);
  assert.ok(s.day.hours.length > 0 && s.day.hours.length <= 3);
  assert.equal(s.spreads, Object.keys(SPREADS).length);
  assert.equal(s.writeFree, 10);
  assert.ok(!/gia|price|vang|gold|rate/i.test(Object.keys(s).join(",")), "khong mang so lieu gia");
  // Thuan: cung thoi diem -> cung ket qua; ngay khac -> doi ngay
  assert.deepEqual(homeStory({ now, writeFree: 10 }), s);
  assert.notEqual(homeStory({ now: now + 86_400_000 }).date, s.date);
  assert.equal(homeStory({ now }).writeFree, 0);
});

test("HomeStory: 5 chuong theo dung thu tu + ket chuyen 0 dong, CTA dung tien ich that", () => {
  const order = ["quesang", "vang", "aiwrite", "ngaytot", "tarot"].map((id) => STORY.indexOf(`id="${id}"`));
  assert.ok(order.every((i) => i > 0), JSON.stringify(order));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  for (const q of ['app: "huyenhoc", tab: "quesang"', 'app: "tienich", tab: "vang"', 'app: "aiwrite"', 'app: "huyenhoc", tab: "ngaytot"', 'app: "huyenhoc", tab: "tarot"']) {
    assert.ok(STORY.includes(q), q);
  }
  assert.ok(STORY.indexOf('data-testid="story-final"') > Math.max(...order));
  for (const href of ["/nhan-tin", "/quyen-gop", "/canh-bao"]) assert.ok(STORY.includes(`href="${href}"`), href);
  // Ban cua hang: an trang / ung dung khong co trong app (lib/store-channel)
  assert.match(STORY, /href="\/quyen-gop"[^>]*data-store-hide/);
  assert.match(STORY, /href="\/canh-bao"[^>]*data-store-hide/);
  assert.match(STORY, /id="aiwrite"[^>]*store=\{false\}/);
  // Chi 1 nut primary (khong spam CTA)
  assert.equal((STORY.match(/variant: "primary"/g) || []).length, 1);
});

test("HomeStory: khong hua sai, khong giao dien AI chung chung, khong inline style (CSP)", () => {
  assert.doesNotMatch(STORY, /style=\{\{/);
  assert.doesNotMatch(STORY, /(violet|purple|fuchsia|indigo)-\d/);
  assert.doesNotMatch(STORY, /tốt nhất|chính xác 100|đảm bảo|cam kết|bí mật|thay đổi cuộc đời|kỷ nguyên|mở khoá tiềm năng/i);
  assert.match(STORY, /tham khảo/);
  assert.match(STORY, /không mở khoá tính năng nào/);
  // Khong ghi cung so gia vang / ty gia (vd. 8x.xxx.xxx, 25.xxx)
  assert.doesNotMatch(STORY, /\d{2,3}[.,]\d{3}([.,]\d{3})?\s*(đ|₫|VND|triệu)/i);
});

test("HomeStory: fallback IO chi chay khi khong co scroll-driven, ton trong reduced-motion + tier 3", () => {
  assert.match(STORY, /CSS\?\.supports\?\.\("animation-timeline: view\(\)"\)/);
  assert.match(STORY, /prefers-reduced-motion: reduce/);
  assert.match(STORY, /glassTier === "3"/);
  assert.match(STORY, /io\.disconnect\(\)/);
  assert.match(STORY, /loading="lazy"/);
  assert.match(STORY, /width=\{44\} height=\{75\}/);
});

test("scrolltide.css: moi hieu ung nam trong no-preference, chi opacity / translate / transform", () => {
  // Bo khoi @media print + @keyframes -> phan con lai phai nam tron trong 1 khoi no-preference
  const noPref = CSS.indexOf("@media (prefers-reduced-motion: no-preference)");
  assert.ok(noPref >= 0);
  const before = CSS.slice(0, noPref).replace(/\/\*[\s\S]*?\*\//g, "").trim();
  assert.equal(before, "", "khong co quy tac an noi dung ngoai no-preference");
  assert.match(CSS, /@supports \(animation-timeline: view\(\)\)/);
  assert.equal((CSS_RULES.match(/animation-timeline: view\([^)]*\);/g) || []).length, 3);
  assert.equal((CSS_RULES.match(/:root:not\(\[data-glass-tier="3"\]\)/g) || []).length, 5);
  for (const kf of CSS.match(/@keyframes [^{]+\{[^\n]+/g) || []) {
    const props = [...kf.matchAll(/([a-z-]+):/g)].map((m) => m[1]);
    assert.ok(props.every((p) => ["opacity", "translate", "transform"].includes(p)), kf);
  }
  assert.doesNotMatch(CSS_RULES, /filter|blur|width:|height:|top:|margin/);
  assert.match(read("app/globals.css"), /@import "\.\/scrolltide\.css";/);
});

test("HomeScreen: chen mach truyen sau Tiện ích chính, giu nguyen hero / the / Dock padding", () => {
  const quick = HOME.indexOf("<QuickCard onOpen");
  const story = HOME.indexOf("<HomeStory story={story}");
  const why = HOME.indexOf("<WhyUse />");
  assert.ok(quick > 0 && story > quick && why > story);
  assert.match(HOME, /pb-\[calc\(var\(--dock-safe\)\+2\.5rem\)\]/);
  assert.match(read("app/page.js"), /homeStory\(\{ writeFree: kindLimit\("write"\) \}\)/);
});
