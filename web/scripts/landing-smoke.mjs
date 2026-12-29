#!/usr/bin/env node
// Landing smoke (Task 57): vao THANG trang SEO tu Google / lien ket ngoai (/gia-vang, /ty-gia, /ngay-tot, /que-sang,
// /tarot, /ai-viet, /ghi-chu) bang trinh duyet that, 360px (touch) + 1366px, khach moi + khach quay lai (localStorage co
// cua so dang mo + ban gia cu 10 gio truoc). Kiem:
//   - H1 + CTA chinh hien, KHONG bi che; khong co cua so [role=dialog] nao dang hien (khong tu mo / khoi phuc che trang)
//   - CTA waitlist / ung ho trong trang bam duoc (khong bi cua so che)
//   - tieu de + canonical giu dung HTML server, URL khong bi viet lai
//   - bam "Mở dạng cửa sổ" / "Mở tiện ích" -> cua so mo (chi khi nguoi dung muon)
//   - /gia-vang, /ty-gia: trang va cua so cung 1 moc "Cập nhật lần cuối" (1 nguon du lieu)
//   - deep link /?app=tienich&tab=vang van mo cua so; Back ve trang luc vao -> thay lai trang, khong cua so
// Dung: node web/scripts/landing-smoke.mjs <BASE_URL> [--assert] [--only=<chuoi>]
//   CHROME=<duong dan chrome> (CI: google-chrome) - khong co -> thu @sparticuz/chromium (sandbox local).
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

// cta: nut chinh cua trang; win: cua so mo khi bam (null = trang khong boc Desktop); sync: so moc cap nhat trang / cua so
const PAGES = [
  { path: "/gia-vang", cta: '[data-testid="tool-open"]', win: "tienich", sync: true },
  { path: "/ty-gia", cta: '[data-testid="tool-open"]', win: "tienich", sync: true },
  { path: "/ngay-tot", cta: '[data-testid="guide-open"]', win: "huyenhoc" },
  { path: "/que-sang", cta: '[data-testid="guide-open"]', win: "huyenhoc" },
  { path: "/tarot", cta: '[data-testid="tarot-open"], a[href="#rut-bai"]', win: null },
  { path: "/ai-viet", cta: '[data-testid="guide-open"]', win: "aiwrite" },
  { path: "/ghi-chu", cta: '[data-testid="guide-open"]', win: "notes" },
];
const SCENARIOS = [
  { id: "fresh-360", vp: MOBILE },
  { id: "fresh-1366", vp: DESKTOP },
  { id: "returning-360", vp: MOBILE, returning: true },
  { id: "returning-1366", vp: DESKTOP, returning: true },
];

async function launch() {
  const extra = { paths: [process.cwd(), process.env.SMOKE_DEPS || "/tmp/h"] };
  const load = (name) => require(require.resolve(name, extra));
  const puppeteer = load("puppeteer-core");
  if (process.env.CHROME) return puppeteer.launch({ executablePath: process.env.CHROME, headless: true, args: ["--no-sandbox", "--hide-scrollbars"] });
  const chromium = load("@sparticuz/chromium").default;
  return puppeteer.launch({ args: chromium.args, executablePath: await chromium.executablePath(), headless: true });
}

/** HTML server: <title> + canonical (de so voi DOM sau hydrate). */
async function serverHead(path) {
  const html = await (await fetch(`${BASE}${path}`, { headers: { "user-agent": MOBILE_UA } })).text();
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || "";
  const canonical = (html.match(/rel="canonical" href="([^"]+)"/) || [])[1] || "";
  // Giai ma 1 luot (khong giai ma kep "&amp;lt;" -> "<")
  const ENT = { "&amp;": "&", "&#x27;": "'", "&#39;": "'", "&quot;": '"', "&lt;": "<", "&gt;": ">" };
  const decode = (s) => s.replace(/&(?:amp|#x27|#39|quot|lt|gt);/g, (m) => ENT[m]);
  return { title: decode(title), canonical };
}

// Chay trong trang: trang thai landing (chi doc DOM)
function probe(ctaSel) {
  const vh = innerHeight;
  const hit = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    const x = Math.min(innerWidth - 2, Math.max(1, r.x + Math.min(r.width / 2, 40)));
    const y = Math.min(vh - 2, Math.max(1, r.y + r.height / 2));
    const at = document.elementFromPoint(x, y);
    return Boolean(at && (el.contains(at) || at.contains(el)));
  };
  const h1 = document.querySelector("h1");
  const r1 = h1?.getBoundingClientRect();
  const wins = [...document.querySelectorAll('[role="dialog"][data-testid^="window-"]')]
    .filter((w) => !w.className.includes("pointer-events-none") && getComputedStyle(w).visibility !== "hidden")
    .map((w) => w.dataset.testid);
  const cta = document.querySelector(ctaSel);
  return {
    h1: (h1?.textContent || "").trim().slice(0, 40),
    h1InView: Boolean(r1 && r1.top >= 0 && r1.top < vh),
    h1Hit: hit(h1),
    cta: Boolean(cta),
    wins,
    title: document.title,
    canonical: document.querySelector('link[rel="canonical"]')?.href || "",
    path: location.pathname + location.search,
    // Tran ngang: dien thoai mo rong layout viewport (innerWidth > khung nhin) -> ca trang bi thu nho
    ovx: Math.max(innerWidth, document.scrollingElement.scrollWidth) - document.documentElement.clientWidth,
  };
}

/** Cuon toi phan tu roi kiem khong bi che (elementFromPoint). */
async function hitAfterScroll(page, sel) {
  return page.evaluate(async (s) => {
    // Bo qua phan tu nam trong cua so dang thu gon (an, khong bam duoc theo thiet ke)
    const els = [...document.querySelectorAll(s)].filter((el) => {
      const d = el.closest('[role="dialog"]');
      return !d || (!d.className.includes("pointer-events-none") && getComputedStyle(d).visibility !== "hidden");
    });
    const out = [];
    for (const el of els) {
      el.scrollIntoView({ block: "center", behavior: "instant" });
      await new Promise((r) => setTimeout(r, 250));
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue; // an (vd. dang dong) -> bo qua
      const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      out.push({ id: el.dataset.testid || el.textContent.trim().slice(0, 20), ok: Boolean(at && (el.contains(at) || at.contains(el))), by: at ? (at.closest("[data-testid]")?.dataset.testid || at.tagName) : null });
    }
    window.scrollTo(0, 0);
    return out;
  }, sel);
}

const sourceLines = (page) => page.evaluate(() => {
  const win = document.querySelector('[role="dialog"][data-testid="window-tienich"]');
  const pageLine = [...document.querySelectorAll('[data-testid="tool-frame"] [data-testid="source-line"]')].map((e) => e.textContent.trim());
  const winLine = win ? [...win.querySelectorAll('[data-testid="source-line"]')].map((e) => e.textContent.trim()) : [];
  return { pageLine, winLine };
});

async function runScenario(browser, S) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  if (S.vp.isMobile) await page.setUserAgent(MOBILE_UA);
  await page.setViewport(S.vp);
  if (S.returning) {
    // Khach quay lai: lan truoc mo cua so Tien ich (phong to) + Huyen hoc, con ban gia luu tren may tu 10 gio truoc
    await page.evaluateOnNewDocument(() => {
      if (sessionStorage.getItem("__seeded")) return;
      sessionStorage.setItem("__seeded", "1");
      const old = new Date(Date.now() - 10 * 3600e3).toISOString();
      const w = (app, z, more = {}) => ({ app, z, x: 40, y: 60, minimized: false, maximized: false, mini: false, ...more });
      try {
        localStorage.setItem("tocvinhuni:onboarding.v1", JSON.stringify("done"));
        localStorage.setItem("tocvinhuni:desktop.windows", JSON.stringify([w("huyenhoc", 1), w("tienich", 2, { maximized: true }), w("notes", 3), w("aiwrite", 4)]));
        localStorage.setItem("tocvinhuni:tienich.market", JSON.stringify({
          at: old, goldAt: old, gold: [{ name: "Vàng miếng SJC 1L", buy: 1e6, sell: 1.1e6, source: "SJC" }],
          world: null, fx: { at: old, rates: [] }, sources: ["SJC"],
        }));
      } catch { /* */ }
    });
  }
  const issues = [];
  const rows = [];
  for (const P of PAGES) {
    if (ONLY && !`${S.id}${P.path}`.includes(ONLY)) continue;
    const head = await serverHead(P.path);
    await page.goto(`${BASE}${P.path}`, { waitUntil: "load", timeout: 60000 });
    await sleep(2800); // hydrate + hieu ung khoi phuc cua so / deep link
    const s = await page.evaluate(probe, P.cta);
    const bad = [];
    if (!s.h1 || !s.h1InView || !s.h1Hit) bad.push(`H1 khong hien / bi che (${JSON.stringify({ h1: s.h1, inView: s.h1InView, hit: s.h1Hit })})`);
    if (!s.cta) bad.push("thieu CTA chinh");
    if (s.ovx > 1) bad.push(`tran ngang ${s.ovx}px`);
    if (s.wins.length) bad.push(`cua so tu mo che trang: ${s.wins.join(", ")}`);
    if (s.path !== P.path) bad.push(`URL bi viet lai: ${s.path}`);
    if (head.title && s.title !== head.title) bad.push(`tieu de doi: "${s.title}" != "${head.title}"`);
    if (!head.canonical.endsWith(P.path) || s.canonical !== head.canonical) bad.push(`canonical sai: ${s.canonical} / ${head.canonical}`);
    const ctaHit = (await hitAfterScroll(page, P.cta)).slice(0, 1);
    if (!ctaHit.length || !ctaHit[0].ok) bad.push(`CTA chinh bi che (${JSON.stringify(ctaHit)})`);
    const money = await hitAfterScroll(page, '[data-testid^="waitlist-open-"], [data-testid^="donate-open-"]');
    for (const m of money) if (!m.ok) bad.push(`${m.id} bi che boi ${m.by}`);
    let opened = null, sync = null;
    if (P.win) {
      // Nguoi dung CHU DONG mo cua so: bam that (tap o 360, chuot o 1366)
      const pt = await page.$eval(P.cta, async (el) => {
        el.scrollIntoView({ block: "center", behavior: "instant" });
        await new Promise((r) => setTimeout(r, 250));
        const r = el.getBoundingClientRect();
        return { x: r.x + Math.min(r.width / 2, 40), y: r.y + r.height / 2 };
      });
      if (S.vp.isMobile) await page.touchscreen.tap(pt.x, pt.y); else await page.mouse.click(pt.x, pt.y);
      const t0 = Date.now();
      while (Date.now() - t0 < 8000) {
        opened = await page.evaluate((app) => {
          const w = document.querySelector(`[role="dialog"][data-testid="window-${app}"]`);
          return Boolean(w && !w.className.includes("pointer-events-none"));
        }, P.win);
        if (opened) break;
        await sleep(250);
      }
      if (!opened) bad.push(`bam CTA khong mo cua so ${P.win}`);
      if (P.sync && opened) {
        let l = await sourceLines(page);
        const t1 = Date.now();
        while (Date.now() - t1 < 8000 && (!l.winLine.length || !l.pageLine.length || l.winLine[0] !== l.pageLine[0])) {
          await sleep(400);
          l = await sourceLines(page);
        }
        if (!l.pageLine.length && !l.winLine.length) sync = "khong co du lieu (nguon khong toi duoc)";
        else {
          sync = l.winLine[0] === l.pageLine[0] ? `cung moc: ${l.pageLine[0]}` : `LECH: trang "${l.pageLine[0]}" / cua so "${l.winLine[0]}"`;
          if (l.winLine[0] !== l.pageLine[0]) bad.push(`2 moc cap nhat khac nhau: trang "${l.pageLine[0]}" vs cua so "${l.winLine[0]}"`);
        }
      }
      // Dong cua so vua mo -> trang sau khong bi anh huong boi cua so cua trang truoc (khach moi)
      if (!S.returning) await page.evaluate(() => localStorage.removeItem("tocvinhuni:desktop.windows"));
    }
    if (bad.length) issues.push(...bad.map((b) => `${P.path}: ${b}`));
    rows.push({ path: P.path, h1: s.h1, ovx: s.ovx, wins: s.wins.length, ctaHit: ctaHit[0]?.ok ?? false, money: `${money.filter((m) => m.ok).length}/${money.length}`, opened, sync });
  }
  // Deep link /?app= van mo cua so; Back ve trang luc vao -> trang, khong cua so
  if (!ONLY || ONLY.includes("deeplink")) {
    await page.goto(`${BASE}/gia-vang`, { waitUntil: "load", timeout: 60000 });
    await sleep(1500);
    await page.goto(`${BASE}/?app=tienich&tab=vang`, { waitUntil: "load", timeout: 60000 });
    await sleep(3500);
    const dl = await page.evaluate(() => ({
      path: location.pathname + location.search,
      open: [...document.querySelectorAll('[role="dialog"][data-testid="window-tienich"]')].some((w) => !w.className.includes("pointer-events-none")),
    }));
    if (!dl.open) issues.push(`deep link /?app=tienich&tab=vang khong mo cua so (${dl.path})`);
    await page.goBack({ waitUntil: "load", timeout: 60000 }).catch(() => {});
    await sleep(2500);
    const back = await page.evaluate(probe, '[data-testid="tool-open"]');
    if (back.path !== "/gia-vang" || back.wins.length || !back.h1Hit) issues.push(`Back ve /gia-vang: ${JSON.stringify({ path: back.path, wins: back.wins, h1Hit: back.h1Hit })}`);
    rows.push({ path: "deeplink+back", h1: back.h1, wins: back.wins.length, opened: dl.open, sync: dl.path });
  }
  await ctx.close();
  return { id: S.id, rows, issues };
}

const browser = await launch();
const results = [];
try {
  for (const S of SCENARIOS) {
    if (ONLY && !ONLY.startsWith("/") && !S.id.includes(ONLY) && ONLY !== "deeplink") continue;
    const r = await runScenario(browser, S);
    results.push(r);
    console.log(`\n## ${r.id}`);
    console.table(r.rows);
    if (r.issues.length) console.log(r.issues.map((x) => `✗ ${x}`).join("\n"));
  }
} finally {
  await browser.close();
}
const all = results.flatMap((r) => r.issues.map((x) => `${r.id} ${x}`));
const summary = results.map((r) => `${r.id}: ${r.issues.length ? `${r.issues.length} loi` : "OK"}`).join(" | ");
if (CI) console.log(`::${all.length ? "error" : "notice"} title=Landing smoke::${all.length ? all.slice(0, 12).join(" | ") : summary}`);
console.log(all.length ? `\n✗ ${all.length} vi pham` : `\n✓ Landing smoke OK (${summary})`);
if (ASSERT && all.length) process.exit(1);
