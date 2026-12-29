#!/usr/bin/env node
// Scroll smoke cho Sanh (Scrolltide - "Một ngày trên Sảnh"): mo trang chu bang trinh duyet THAT, cuon bang thao tac that
// (touch o 360px, banh xe chuot o 1366px), do phan tu cuon + trang thai tung chuong LUC DANG DI VAO man hinh
// (hieu ung co nhin thay khong) va luc cuoi (noi dung co hien du khong). Kich ban:
//   fresh     : khach lan dau (khong localStorage)
//   returning : khach quay lai - lan truoc da mo 1 tien ich (Desktop tung khoi phuc cua so che Sanh)
//   reduced   : prefers-reduced-motion: reduce -> khong hieu ung, noi dung hien ngay
//   nojs      : tat JavaScript -> noi dung van hien + cuon duoc
// Dung: node web/scripts/scroll-smoke.mjs <BASE_URL> [--assert]
//   CHROME=<duong dan chrome> (CI: google-chrome) - khong co -> thu @sparticuz/chromium (sandbox local).
//   --assert: thoat ma 1 khi vi pham (khong cuon toi cuoi, chuong khong hien, tran ngang, CTA bi che, cua so che Sanh,
//   hieu ung khong nhin thay o che do thuong). Khong --assert: chi bao cao (dung de tai hien).
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const BASE = (process.argv[2] || "http://localhost:3000").replace(/\/$/, "");
const ASSERT = process.argv.includes("--assert");
const ONLY = (process.argv.find((a) => a.startsWith("--only=")) || "").slice(7);
const CI = Boolean(process.env.GITHUB_ACTIONS);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const MOBILE = { width: 360, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const DESKTOP = { width: 1366, height: 800 };
const MOBILE_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
const SCENARIOS = [
  { id: "fresh-360", vp: MOBILE, touch: true },
  { id: "fresh-1366", vp: DESKTOP },
  { id: "returning-360", vp: MOBILE, touch: true, returning: true },
  { id: "returning-1366", vp: DESKTOP, returning: true },
  { id: "reduced-360", vp: MOBILE, touch: true, reduced: true },
  { id: "reduced-1366", vp: DESKTOP, reduced: true },
  { id: "nojs-360", vp: MOBILE, touch: true, nojs: true },
  { id: "nojs-1366", vp: DESKTOP, nojs: true },
].filter((s) => !ONLY || s.id.includes(ONLY));

async function launch() {
  // CI: puppeteer-core cai tam canh script (khong vao package.json); sandbox local: thu muc DEPS (mac dinh /tmp/h)
  const extra = { paths: [process.cwd(), process.env.SMOKE_DEPS || "/tmp/h"] };
  const load = (name) => require(require.resolve(name, extra));
  const puppeteer = load("puppeteer-core");
  if (process.env.CHROME) return puppeteer.launch({ executablePath: process.env.CHROME, headless: true, args: ["--no-sandbox", "--hide-scrollbars"] });
  const chromium = load("@sparticuz/chromium").default;
  return puppeteer.launch({ args: chromium.args, executablePath: await chromium.executablePath(), headless: true });
}

/** Vuot that bang su kien touch (CDP) - di cham de it quan tinh -> buoc cuon on dinh. */
async function swipe(cdp, x, y0, dy) {
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: y0 }] });
  const n = 10;
  for (let i = 1; i <= n; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y0 - (dy * i) / n }] });
    await sleep(24);
  }
  await sleep(60); // dung lai truoc khi nhac tay -> khong fling
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

// Chay trong trang: anh chup trang thai (chi doc DOM / style)
function snapshot() {
  const se = document.scrollingElement;
  const vh = innerHeight;
  const chapters = [...document.querySelectorAll('[data-testid^="story-ch-"],[data-testid="story-final"]')].map((el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    const t = s.translate === "none" ? 0 : Number.parseFloat(s.translate.split(" ")[1] || s.translate) || 0;
    return { id: el.dataset.testid.replace("story-", ""), top: Math.round(r.top), rel: r.top / vh, op: Number(s.opacity), ty: Math.round(t * 10) / 10 };
  });
  const drift = [...document.querySelectorAll(".tide-drift")].map((el) => {
    const s = getComputedStyle(el);
    return s.translate === "none" ? 0 : Number.parseFloat(s.translate.split(" ")[1] || "0") || 0;
  });
  const prog = document.querySelector(".tide-progress");
  const m = prog ? getComputedStyle(prog).transform.match(/matrix\(([^)]+)\)/) : null;
  const center = document.elementFromPoint(innerWidth / 2, vh / 2);
  const win = center?.closest("[role=dialog][data-testid^='window-']");
  return {
    y: Math.round(scrollY), sh: se.scrollHeight, ch: se.clientHeight, se: se.tagName,
    ovx: se.scrollWidth - se.clientWidth, url: location.pathname + location.search,
    windows: document.querySelectorAll("[role=dialog][data-testid^='window-']").length, centerWindow: win ? win.dataset.testid : null,
    chapters, drift, progress: m ? Number(m[1].split(",")[3]) : null,
  };
}

async function runScenario(browser, S) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  if (S.touch) await page.setUserAgent(MOBILE_UA);
  await page.setViewport(S.vp);
  if (S.reduced) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  if (S.nojs) await page.setJavaScriptEnabled(false);
  else await page.evaluateOnNewDocument(() => { try { localStorage.setItem("tocvinhuni:onboarding.v1", JSON.stringify("done")); } catch { /* */ } });
  const issues = [];
  if (S.returning) {
    // Lan truoc: mo Gia vang tu Sanh -> Desktop luu cua so; lan nay quay lai "/"
    await page.goto(`${BASE}/`, { waitUntil: "load", timeout: 60000 });
    await sleep(2500);
    await page.$eval('[data-testid="home-quick-vang"]', (el) => el.click());
    await sleep(2500);
  }
  await page.goto(`${BASE}/`, { waitUntil: "load", timeout: 60000 });
  await sleep(S.nojs ? 1500 : 3500);
  const cdp = await page.createCDPSession();
  const start = await page.evaluate(snapshot);
  const maxScroll = start.sh - start.ch;
  const enter = {}; // opacity / translate luc chuong vua vao man hinh (top o 60-92% chieu cao)
  let driftMin = Infinity, driftMax = -Infinity, progMid = null, ovx = start.ovx, last = -1, stuck = 0, steps = 0;
  const trail = [start.y];
  const rec = (s) => {
    for (const c of s.chapters) if (c.rel > 0.6 && c.rel < 0.92 && !(c.id in enter)) enter[c.id] = { op: Math.round(c.op * 100) / 100, ty: c.ty };
    for (const d of s.drift) { driftMin = Math.min(driftMin, d); driftMax = Math.max(driftMax, d); }
    if (progMid === null && s.chapters[2] && s.chapters[2].rel < 0.5) progMid = s.progress;
    ovx = Math.max(ovx, s.ovx);
  };
  rec(start);
  for (let i = 0; i < 120; i++) {
    if (S.touch) await swipe(cdp, Math.round(S.vp.width / 2), Math.round(S.vp.height * 0.55), 150);
    else { await page.mouse.move(Math.round(S.vp.width / 3), 400); await page.mouse.wheel({ deltaY: 150 }); }
    await sleep(140);
    const s = await page.evaluate(snapshot);
    steps += 1;
    rec(s);
    if (s.y === last) { stuck += 1; if (stuck >= 3) break; } else { stuck = 0; trail.push(s.y); }
    last = s.y;
  }
  const end = await page.evaluate(snapshot);
  // CTA trong mach truyen: dua ra giua man hinh, khong bi phan tu khac (Dock / cua so) che
  const covered = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="story-cta-"]')].filter((el) => {
    el.scrollIntoView({ block: "center" });
    const r = el.getBoundingClientRect();
    const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return !el.contains(t);
  }).map((el) => el.dataset.testid));
  await ctx.close();

  const reachedEnd = end.y >= maxScroll - 2;
  const endOps = Object.fromEntries(end.chapters.map((c) => [c.id, Math.round(c.op * 100) / 100]));
  const startOps = Object.fromEntries(start.chapters.map((c) => [c.id, Math.round(c.op * 100) / 100]));
  const result = {
    id: S.id, vp: `${S.vp.width}x${S.vp.height}`, scroller: start.se, scrollHeight: start.sh, clientHeight: start.ch, maxScroll,
    landing: start.url, windowsOpen: start.windows, centerWindow: start.centerWindow,
    reached: end.y, reachedEnd, steps, trail: `${trail.slice(0, 4).join(",")}…${trail.slice(-2).join(",")}`,
    opStart: startOps, opEnter: enter, opEnd: endOps,
    drift: Number.isFinite(driftMin) ? `${driftMin.toFixed(1)}..${driftMax.toFixed(1)}px` : "-", progressMid: progMid,
    overflowX: ovx, ctaCovered: covered,
  };

  // Danh gia
  if (start.centerWindow) issues.push(`cua so ${start.centerWindow} che Sanh khi vao "/"`);
  if (!reachedEnd) issues.push(`khong cuon toi cuoi (${end.y}/${maxScroll})`);
  if (Object.values(endOps).some((o) => o < 0.99)) issues.push(`chuong chua hien sau khi cuon: ${JSON.stringify(endOps)}`);
  if (ovx > 0) issues.push(`tran ngang ${ovx}px`);
  if (covered.length) issues.push(`CTA bi che: ${covered.join(",")}`);
  if (S.reduced && Object.values(startOps).some((o) => o < 0.99)) issues.push("reduced-motion van an noi dung luc dau");
  if (S.reduced && Object.values(enter).some((e) => e.op < 0.99 || Math.abs(e.ty) > 0.5)) issues.push("reduced-motion van co hieu ung reveal");
  if (!S.reduced && !S.nojs) {
    // Hieu ung nhin thay: luc chuong vua vao man hinh phai con mo / lech ro rang, roi hien han
    const ent = Object.values(enter);
    const visible = ent.filter((e) => e.op <= 0.85 || Math.abs(e.ty) >= 8).length;
    if (ent.length < 5 || visible < Math.ceil(ent.length * 0.6)) issues.push(`hieu ung reveal kho thay (${visible}/${ent.length} chuong con mo/lech khi vao man hinh)`);
    if (!(driftMax - driftMin >= 60)) issues.push(`parallax qua nhe (${result.drift})`);
  }
  result.issues = issues;
  return result;
}

const browser = await launch();
let failed = 0;
try {
  for (const S of SCENARIOS) {
    let r;
    try { r = await runScenario(browser, S); } catch (e) { r = { id: S.id, issues: [`loi chay: ${String(e).slice(0, 200)}`] }; }
    const line = JSON.stringify(r);
    console.log(line);
    if (r.issues.length) failed += 1;
    if (CI) {
      const level = r.issues.length ? (ASSERT ? "error" : "warning") : "notice";
      console.log(`::${level} title=Scroll smoke ${r.id}::${line.replace(/%/g, "%25").replace(/\r?\n/g, " ")}`);
    }
  }
} finally {
  await browser.close();
}
console.log(failed ? `${failed}/${SCENARIOS.length} kich ban co van de` : `OK ${SCENARIOS.length}/${SCENARIOS.length} kich ban`);
if (ASSERT && failed) process.exit(1);
