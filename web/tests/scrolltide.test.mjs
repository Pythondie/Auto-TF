// Sanh: mach ke chuyen "Một ngày trên Sảnh" (Task 53) -> Task 55 trang chu den / trang dien anh: chuong ghim + hinh
// bien dang, the xep chong, loader, menu toan man hinh. Du lieu that (lib/home-story), khong thu vien chuyen dong,
// ton trong giam chuyen dong / tat JS / may yeu, CTA khong spam.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const { homeStory } = await import("../lib/home-story.js");
const { morningReading, vnDate } = await import("../lib/morning.js");
const { SPREADS } = await import("../lib/tarot.js");

const STORY = read("app/_desktop/HomeStory.js");
const CSS = read("app/home.css");
const CSS_RULES = CSS.replace(/\/\*[\s\S]*?\*\//g, "");
const HOME = read("app/_desktop/HomeScreen.js");
const FX = read("app/_desktop/home/useHomeFx.js");
const MENU = read("app/_desktop/home/HomeHeader.js");
const CONTENT = read("app/_desktop/home/content.js");
const STAGE = read("app/_desktop/home/Stage.js");
const EXTRAS = read("app/_desktop/home/Extras.js");
const { shapePoints, lerpPoints, pathOf } = await import("../lib/home-shapes.js");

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
  // Chi 1 nut dac (khong spam CTA)
  assert.equal((STORY.match(/h-btn--solid/g) || []).length, 1);
  assert.match(STORY, /className=\{SOLID\}/);
});

test("Sanh: khong hua sai, khong giao dien AI chung chung, khong inline style (CSP)", () => {
  for (const [name, src] of Object.entries({ STORY, HOME, MENU, CONTENT, STAGE, EXTRAS })) {
    assert.doesNotMatch(src, /style=\{\{/, name);
    assert.doesNotMatch(src, /(violet|purple|fuchsia|indigo)-\d/, name);
    assert.doesNotMatch(src, /tốt nhất|chính xác 100|đảm bảo|cam kết|bí mật|thay đổi cuộc đời|kỷ nguyên|mở khoá tiềm năng/i, name);
    // Khong ghi cung so gia vang / ty gia (vd. 8x.xxx.xxx, 25.xxx)
    assert.doesNotMatch(src, /\d{2,3}[.,]\d{3}([.,]\d{3})?\s*(đ|₫|VND|triệu)/i, name);
  }
  assert.match(STORY, /tham khảo/);
  assert.match(STORY, /không mở khoá tính năng nào/);
  assert.match(STORY, /loading="lazy"/);
  assert.match(STORY, /width=\{44\} height=\{75\}/);
});

test("useHomeFx: hieu ung chi bat qua html[data-fx] (JS), ton trong reduced-motion / tier 3 / nut Dung, co luoi an toan", () => {
  assert.match(FX, /prefers-reduced-motion: reduce/);
  assert.match(FX, /glassTier !== "3"/);
  assert.match(FX, /dataset\.motion !== "paused"/);
  assert.match(FX, /html\.dataset\.fx = "on"/);
  assert.match(FX, /delete html\.dataset\.fx/);
  assert.match(FX, /io\?\.disconnect\(\)/);
  assert.match(FX, /const safety = \(\) =>/); // dung cuon ma muc trong man hinh van an -> hien ngay
  assert.match(FX, /root\.querySelectorAll\("\[data-rv\]"\)\.forEach\(reveal\)/); // tat hieu ung -> hien het
  assert.match(FX, /passive: true/);
  // Ghi qua CSSOM (CSP) + DOC truoc GHI sau
  assert.match(FX, /setProperty\("--ex"/);
  assert.ok(FX.indexOf("// ---- DOC ----") < FX.indexOf("// ---- GHI ----"));
  // Nut Dung hieu ung: luu localStorage, gan html[data-motion]
  assert.match(MENU, /writeStore\(MOTION_KEY/);
  assert.match(MENU, /dataset\.motion = "paused"/);
});

test("home.css: KHONG AN GI khi thieu data-fx (tat JS / JS loi); loader + menu + con tro khong chan noi dung", () => {
  const rules = [...CSS_RULES.replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "").matchAll(/([^{};]+)\{([^{}]*)\}/g)]
    .map((m) => ({ sel: m[1].trim(), body: m[2] }));
  assert.ok(rules.length > 100, String(rules.length));
  const hides = rules.filter((r) => /opacity:\s*0;|visibility:\s*hidden|display:\s*none|transform: translate3d\(0, 1[01]5%/.test(r.body));
  // Ngoai cong data-fx chi duoc an: lop trang tri / menu dong / loader / con tro / nut Cua so luc menu mo / thanh tien trinh
  const OK = /^html\[data-fx="on"\]|\.h-menu|\.h-loader|\.h-cursor|\.h-prog|\.h-day__(morph|foot|clock)|\.h-card::after|\.h-card__art|\.h-scroll|\[data-dock-nav\]|^\.h-day\[data-step/;
  for (const r of hides) for (const sel of r.sel.split(",")) assert.match(sel.trim(), OK, sel);
  // Loader: mac dinh an; chi hien khi bat script + khong giam chuyen dong; tu ket thuc (forwards), khong nhan chuot
  assert.match(CSS_RULES, /\.h-loader \{ display: none; \}/);
  const media = CSS_RULES.indexOf("@media (scripting: enabled) and (prefers-reduced-motion: no-preference)");
  assert.ok(media > 0 && CSS_RULES.indexOf(".home .h-loader {") > media);
  assert.match(CSS_RULES, /animation: hl-out [^;]+ forwards;/);
  assert.match(CSS_RULES, /\.home \.h-loader \{[^}]*pointer-events: none;/);
  assert.match(CSS_RULES, /to \{ clip-path: inset\(0 0 100% 0\); visibility: hidden; \}/);
  // Menu: an bang visibility khi dong; reduced-motion -> chi mo dan
  assert.match(CSS_RULES, /\.h-menu \{[^}]*visibility: hidden;[^}]*clip-path: circle\(0px/);
  assert.match(CSS_RULES, /@media \(prefers-reduced-motion: reduce\) \{\s*\.h-menu, \.h-menu\[data-open\] \{ clip-path: none;/);
  // Con tro + lop hat: khong nhan chuot
  assert.match(CSS_RULES, /\.h-cursor__dot, \.h-cursor__ring \{[^}]*pointer-events: none;/);
  assert.match(CSS_RULES, /\.home-grain \{[^}]*pointer-events: none;/);
  // Chuong ghim + the xep chong: chieu cao ghim chi khi data-fx; the chua cho nut Cua so
  assert.match(CSS_RULES, /html\[data-fx="on"\] \.h-day \{ height: 500svh;/);
  assert.match(CSS_RULES, /\.h-stack__item \{ position: sticky;/);
  assert.match(CSS_RULES, /calc\(100svh - var\(--hh\) - var\(--home-safe\)/);
  // Marquee ton trong giam chuyen dong + nut Dung; tam dung khi re chuot
  assert.match(CSS_RULES, /\.h-mq:hover \.h-mq__track \{ animation-play-state: paused; \}/);
  assert.match(CSS_RULES, /:root\[data-motion="paused"\] :is\(\.h-tick__list, \.h-scroll__line > span, \.h-mq__track\) \{ animation: none; \}/);
  assert.doesNotMatch(CSS_RULES, /@media \(prefers-reduced-motion: reduce\)[^@]*\.h-mq__track \{ animation:/);
  assert.match(read("app/globals.css"), /@import "\.\/home\.css";/);
  // Font hien thi tu host (OFL), khai bao trong fonts.css
  assert.match(read("app/fonts.css"), /font-family: 'Unbounded Variable';[^}]*font-display: swap;/);
});

test("Menu toan man hinh: Esc / nut dong, khoa cuon nen, giu + tra focus, an nut Cua so khi mo", () => {
  assert.match(MENU, /role="dialog" aria-modal="true"/);
  assert.match(MENU, /inert=\{!open\}/);
  assert.match(MENU, /e\.key === "Escape"/);
  assert.match(MENU, /e\.key !== "Tab"/); // vong focus
  assert.match(MENU, /html\.style\.setProperty\("overflow", "hidden"\)/);
  assert.match(MENU, /html\.style\.removeProperty\("overflow"\)/);
  assert.match(MENU, /btnRef\.current\?\.focus\(\{ preventScroll: true \}\)/);
  assert.match(MENU, /html\.dataset\.menu = "open"/);
  assert.match(MENU, /aria-expanded=\{open\}/);
  assert.match(CSS_RULES, /html\[data-menu="open"\] \[data-dock-nav\] \{ opacity: 0; visibility: hidden;/);
  assert.match(read("app/_desktop/WindowSwitcher.js"), /data-dock-nav=""/);
  // Menu liet ke tien ich chinh that + chuong
  for (const q of ['tab: "quesang"', 'tab: "vang"', 'tab: "ngaytot"', 'tab: "tarot"', 'app: "aiwrite"']) assert.ok(CONTENT.slice(CONTENT.indexOf("MENU_MAIN")).includes(q), q);
});

test("HomeScreen: thu tu chuong hero -> marquee -> loi sam -> bo tien ich -> mot ngay -> dung ngay -> bat dau; padding day", () => {
  const order = ["<Hero onOpen", "<Marquee />", "<Intro initialQuote", "<Groups onOpen", "<HomeStory story={story}", "<Stack onOpen", "<Final onOpen"].map((x) => HOME.indexOf(x));
  assert.ok(order.every((i) => i > 0), JSON.stringify(order));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.match(HOME, /pb-\[calc\(var\(--dock-safe\)\+1rem\)\]/);
  assert.match(HOME, /data-testid="daily-quote-text"/); // kiem tra deploy (deploy.yml) can testid nay
  assert.match(HOME, /data-testid="desktop-icons"/);
  assert.match(read("app/page.js"), /homeStory\(\{ writeFree: kindLimit\("write"\) \}\)/);
  assert.match(read("app/page.js"), /const loader = !sp\?\.app && !\(await cookies\(\)\)\.get\("sanh_seen"\)/);
});

test("home-shapes: N diem, chuan hoa [-1,1], bat dau dinh tren, cung chieu, noi suy dung dau mut", () => {
  for (const name of ["circle", "hexagon", "page", "square", "crescent", "star"]) {
    const pts = shapePoints(name, 64);
    assert.equal(pts.length, 64, name);
    assert.ok(pts.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y) && Math.abs(x) <= 1.01 && Math.abs(y) <= 1.01), name);
    const minY = Math.min(...pts.map((p) => p[1]));
    assert.ok(Math.abs(pts[0][1] - minY) < 0.05, `${name} bat dau o dinh tren`);
    // Dien tich co dau tren toa do man hinh (y xuong) > 0 == cung chieu kim dong ho khi nhin
    let a = 0;
    pts.forEach(([x0, y0], i) => { const [x1, y1] = pts[(i + 1) % pts.length]; a += x0 * y1 - x1 * y0; });
    assert.ok(a > 0, `${name} cung chieu (${a})`);
  }
  const c = shapePoints("circle", 8), h = shapePoints("hexagon", 8);
  assert.deepEqual(lerpPoints(c, h, 0), c);
  assert.deepEqual(lerpPoints(c, h, 1), h);
  assert.deepEqual(lerpPoints(c, h, 2), h); // chan [0,1]
  assert.match(pathOf(c), /^M-?\d+\.\d -?\d+\.\d(L-?\d+\.\d -?\d+\.\d){7}Z$/);
});

test("Khong con Dock: nut Cua so chi hien khi co cua so, liet ke / mo lai / dong tat ca, Esc; --dock-safe nho khi khong co", () => {
  assert.equal(existsSync(new URL("../app/_desktop/Dock.js", import.meta.url)), false);
  const desk = read("app/_desktop/Desktop.js");
  assert.doesNotMatch(desk, /dockLayer|<Dock\b/);
  assert.match(desk, /<WindowSwitcher windows=\{windows\}/);
  assert.doesNotMatch(read("app/_desktop/layers.js"), /import\("\.\/Dock"\)/);
  const sw = read("app/_desktop/WindowSwitcher.js");
  assert.match(sw, /if \(!has\) return null;/);
  assert.match(sw, /data-testid=\{`win-switcher-\$\{w\.app\}`\}/);
  assert.match(sw, /data-testid="win-close-all"/);
  assert.match(sw, /e\.key !== "Escape"/);
  assert.match(sw, /aria-expanded=\{open\}/);
  assert.match(sw, /root\.dataset\.dock = ""/);
  const g = read("app/globals.css");
  assert.match(g, /--dock-safe: calc\(16px \+ env\(safe-area-inset-bottom\)\);/);
  assert.match(g, /html\[data-dock\] \{\s*--dock-safe: calc\(72px \+ env\(safe-area-inset-bottom\)\);/);
  // Tai khoan (truoc o cuoi Dock) chuyen vao Muc luc
  assert.match(read("app/_desktop/home/content.js"), /\{ href: "\/tai-khoan", label: "Tài khoản", store: false \}/);
});
