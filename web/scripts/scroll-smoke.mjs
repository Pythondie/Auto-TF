#!/usr/bin/env node
// Scroll smoke cho Sanh (trang chu den / trang dien anh - Task 55): mo trang chu bang trinh duyet THAT, cuon bang thao
// tac that (touch o 360px, banh xe chuot o 1366px) va do:
//   - cuon toi cuoi, khong tran ngang, khong cua so cu che Sanh, CLS / LCP
//   - loader khong chan (pointer-events none, tu tat), hien dan (reveal) co nhin thay, vat the trung tam doi theo cuon,
//     hero parallax, chuong "Một ngày" GHIM that (san khau dung yen >= 3 man hinh, du 5 buoc, hinh bien dang),
//     the xep chong dinh + lun, marquee chay
//   - moi CTA bam duoc o mot vi tri cuon nao do (khong bi nut Cua so / header / the khac che)
//   - menu toan man hinh: mo, khoa cuon nen, focus vao menu, nut Cua so an, Esc dong + tra focus; nut Dung hieu ung
// Kich ban: fresh / returning (lan truoc da mo 1 tien ich) / reduced (prefers-reduced-motion) / nojs (chan moi file JS).
// Dung: node web/scripts/scroll-smoke.mjs <BASE_URL> [--assert] [--only=<id>]
//   CHROME=<duong dan chrome> (CI: google-chrome) - khong co -> thu @sparticuz/chromium (sandbox local).
//   --assert: thoat ma 1 khi vi pham. Khong --assert: chi bao cao (dung de tai hien).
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
  { id: "fresh-360", vp: MOBILE, touch: true, extras: true },
  { id: "fresh-1366", vp: DESKTOP, extras: true },
  { id: "returning-360", vp: MOBILE, touch: true, returning: true },
  { id: "returning-1366", vp: DESKTOP, returning: true },
  { id: "reduced-360", vp: MOBILE, touch: true, reduced: true },
  { id: "reduced-1366", vp: DESKTOP, reduced: true },
  { id: "nojs-360", vp: MOBILE, touch: true, nojs: true },
  { id: "nojs-1366", vp: DESKTOP, nojs: true },
].filter((s) => !ONLY || s.id.includes(ONLY));

// Chrome headless bao (pointer: none) -> kich ban desktop dung trinh duyet rieng gia lap chuot that de kiem con tro
const FINE_POINTER = "--blink-settings=primaryPointerType=4,availablePointerTypes=4,primaryHoverType=2,availableHoverTypes=2";
async function launch(fine = false) {
  // CI: puppeteer-core cai tam canh script (khong vao package.json); sandbox local: thu muc DEPS (mac dinh /tmp/h)
  const extra = { paths: [process.cwd(), process.env.SMOKE_DEPS || "/tmp/h"] };
  const load = (name) => require(require.resolve(name, extra));
  const puppeteer = load("puppeteer-core");
  const more = fine ? [FINE_POINTER] : [];
  if (process.env.CHROME) return puppeteer.launch({ executablePath: process.env.CHROME, headless: true, args: ["--no-sandbox", "--hide-scrollbars", ...more] });
  const chromium = load("@sparticuz/chromium").default;
  return puppeteer.launch({ args: [...chromium.args, ...more], executablePath: await chromium.executablePath(), headless: true });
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
  const num = (v) => Number.parseFloat(v) || 0;
  const rv = [...document.querySelectorAll("[data-rv]")].map((el, i) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    const m = s.transform.match(/matrix\(([^)]+)\)/);
    const words = el.dataset.rv === "words" ? el.querySelector(".rv-w > span") : null;
    const wm = words ? getComputedStyle(words).transform.match(/matrix\(([^)]+)\)/) : null;
    return { i, t: (el.textContent || "").trim().slice(0, 24), rel: r.top / vh, op: Number(s.opacity), ty: m ? num(m[1].split(",")[5]) : 0, wy: wm ? num(wm[1].split(",")[5]) : 0, h: r.height };
  });
  const ec = document.querySelector("[data-eclipse]");
  const ecs = ec ? getComputedStyle(ec) : null;
  const title = document.querySelector(".h-title");
  const tm = title ? getComputedStyle(title).transform.match(/matrix\(([^)]+)\)/) : null;
  const pin = document.querySelector("[data-pin]");
  const stage = pin?.querySelector(".h-day__stage");
  const shape = pin?.querySelector("[data-shape]");
  const cards = [...document.querySelectorAll("[data-card]")].map((c) => ({ top: Math.round(c.getBoundingClientRect().top), stick: num(getComputedStyle(c).top), k: num(c.style.getPropertyValue("--k")) }));
  const center = document.elementFromPoint(innerWidth / 2, vh / 2);
  const win = center?.closest("[role=dialog][data-testid^='window-']");
  return {
    y: Math.round(scrollY), sh: se.scrollHeight, ch: se.clientHeight, ovx: se.scrollWidth - se.clientWidth,
    url: location.pathname + location.search, fx: document.documentElement.dataset.fx || "",
    windows: document.querySelectorAll("[role=dialog][data-testid^='window-']").length, centerWindow: win ? win.dataset.testid : null,
    rv, ec: ecs ? `${ecs.transform}|${ecs.opacity}` : "", titleTy: tm ? num(tm[1].split(",")[5]) : 0,
    pinIn: pin ? (() => { const r = pin.getBoundingClientRect(); return r.top <= 0 && r.bottom >= vh; })() : false,
    stageTop: stage ? Math.round(stage.getBoundingClientRect().top) : null, step: pin?.dataset.step ?? null, d: shape?.getAttribute("d")?.slice(0, 40) || "",
    cards,
    steps: [...document.querySelectorAll('[data-testid^="story-ch-"]')].map((el) => Number(getComputedStyle(el).opacity)),
  };
}

// Chay trong trang: moi CTA co bam duoc o mot vi tri cuon nao do (giua header va nut Cua so, diem giua trung chinh no)
async function ctaCheck() {
  const sel = '[data-testid^="home-cta-"],[data-testid^="home-quick-"],[data-testid^="story-cta-"],[data-testid^="home-final-"]';
  const els = [...document.querySelectorAll(sel)].filter((el) => el.getClientRects().length);
  const ok = new Set();
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const max = document.scrollingElement.scrollHeight - innerHeight;
  // Nut "Cua so dang mo" (thay Dock, chi khi co cua so) o goc phai duoi: CTA phai nam tren no
  const dockTop = (() => { const d = document.querySelector('[data-testid="win-switcher"]'); return d ? d.getBoundingClientRect().top : innerHeight; })();
  for (let y = 0; y <= max + 1; y += Math.round(innerHeight / 5)) {
    window.scrollTo(0, Math.min(y, max));
    await frame();
    await new Promise((r) => setTimeout(r, 60));
    for (const el of els) {
      if (ok.has(el.dataset.testid)) continue;
      const r = el.getBoundingClientRect();
      if (r.top < 56 || r.bottom > dockTop - 2 || r.left < 0 || r.right > innerWidth || getComputedStyle(el).visibility === "hidden") continue;
      const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (el.contains(t)) ok.add(el.dataset.testid);
    }
  }
  return { total: els.length, blocked: els.map((el) => el.dataset.testid).filter((id) => !ok.has(id)) };
}

async function runScenario(browser, S) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  if (S.touch) await page.setUserAgent(MOBILE_UA);
  await page.setViewport(S.vp);
  if (S.reduced) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  if (S.nojs) {
    // "JS hong / bi chan": chan MOI file script (React khong hydrate, useHomeFx khong chay). Khong dung
    // setJavaScriptEnabled(false) vi khi do CDP khong doc duoc DOM (Runtime.callFunctionOn treo).
    await page.setRequestInterception(true);
    page.on("request", (r) => (r.resourceType() === "script" ? r.abort() : r.continue()));
  }
  {
    await page.evaluateOnNewDocument(() => {
      try { localStorage.setItem("tocvinhuni:onboarding.v1", JSON.stringify("done")); } catch { /* */ }
      window.__cls = 0; window.__lcp = 0;
      try {
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true });
        new PerformanceObserver((l) => { const e = l.getEntries().at(-1); if (e) window.__lcp = Math.round(e.startTime); }).observe({ type: "largest-contentful-paint", buffered: true });
      } catch { /* */ }
    });
  }
  const issues = [];
  if (S.returning) {
    // Lan truoc: mo Gia vang tu Sanh -> Desktop luu cua so; lan nay quay lai "/"
    await page.goto(`${BASE}/`, { waitUntil: "load", timeout: 60000 });
    await sleep(2500);
    await page.$eval('[data-testid="home-quick-vang"]', (el) => el.click());
    await sleep(2500);
  }
  await page.goto(`${BASE}/`, { waitUntil: "load", timeout: 60000 });
  // Loader: ngay luc dau KHONG chan bam (pointer-events none) + tu tat
  const loaderEarly = await page.evaluate(() => {
    const l = document.querySelector('[data-testid="home-loader"]');
    const cta = document.querySelector('[data-testid="home-cta-quesang"]');
    const r = cta?.getBoundingClientRect();
    const hit = r ? cta.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) : false;
    const st = l ? getComputedStyle(l) : null;
    const shown = Boolean(st && st.display !== "none" && st.visibility !== "hidden");
    return { present: shown, pe: shown ? st.pointerEvents : null, ctaHit: hit };
  });
  await sleep(3200);
  const loaderLate = await page.evaluate(() => {
    const l = document.querySelector('[data-testid="home-loader"]');
    return l ? getComputedStyle(l).visibility === "hidden" || getComputedStyle(l).display === "none" : true;
  });
  const cdp = await page.createCDPSession();
  const start = await page.evaluate(snapshot);
  const maxScroll = start.sh - start.ch;
  const enter = {}; // trang thai an nhat cua tung khoi reveal khi o nua duoi man hinh
  const ecSet = new Set([start.ec]);
  const stepsSeen = new Set(start.step !== null ? [start.step] : []);
  const shapes = new Set([start.d]);
  let pinStuck = 0, cardStuck = 0, kMax = 0, titleMin = 0, ovx = start.ovx, last = -1, stuck = 0, steps = 0;
  const trail = [start.y];
  const rec = (s, prev) => {
    // Moi khoi: trang thai "an nhat" tung thay khi no nam trong 45% duoi man hinh (nguoi dung thay no dang hien ra)
    for (const r of s.rv) {
      if (!(r.rel > 0.55 && r.rel < 1)) continue;
      const e = enter[r.i] || (enter[r.i] = { op: 1, ty: 0, wy: 0, t: r.t });
      e.op = Math.min(e.op, Math.round(r.op * 100) / 100);
      e.ty = Math.max(e.ty, Math.abs(Math.round(r.ty)));
      e.wy = Math.max(e.wy, Math.abs(Math.round(r.wy)));
    }
    ecSet.add(s.ec);
    if (s.step !== null) stepsSeen.add(s.step);
    shapes.add(s.d);
    if (s.pinIn && s.stageTop === 0 && prev && prev.pinIn && s.y !== prev.y) pinStuck += s.y - prev.y;
    s.cards.forEach((c, i) => { if (i < s.cards.length - 1 && Math.abs(c.top - c.stick) <= 1 && s.cards[i + 1].top < s.ch * 0.6) cardStuck += 1; kMax = Math.max(kMax, c.k); });
    titleMin = Math.min(titleMin, s.titleTy);
    ovx = Math.max(ovx, s.ovx);
  };
  rec(start, null);
  let prev = start;
  for (let i = 0; i < 400; i++) {
    if (S.touch) await swipe(cdp, Math.round(S.vp.width / 2), Math.round(S.vp.height * 0.55), 260);
    else { await page.mouse.move(Math.round(S.vp.width / 3), 400); await page.mouse.wheel({ deltaY: 220 }); }
    await sleep(120);
    const s = await page.evaluate(snapshot);
    steps += 1;
    rec(s, prev);
    prev = s;
    if (s.y === last) { stuck += 1; if (stuck >= 3) break; } else { stuck = 0; trail.push(s.y); }
    last = s.y;
  }
  await sleep(1200); // cho transition reveal cuoi xong
  const end = await page.evaluate(snapshot);
  const metrics = await page.evaluate(() => ({ cls: Math.round((window.__cls || 0) * 1000) / 1000, lcp: window.__lcp || 0 }));
  const cta = await page.evaluate(ctaCheck);

  // Khong con Dock; khach quay lai: cua so cu thu gon -> nut Cua so liet ke, cham 1 lan la mo lai
  const noDock = await page.evaluate(() => !document.querySelector('[data-testid="dock"]'));
  let switcher = null;
  if (S.returning) {
    switcher = { present: Boolean(await page.$('[data-testid="win-switcher"]')) };
    if (switcher.present) {
      if (S.touch) await page.tap('[data-testid="win-switcher"]'); else await page.click('[data-testid="win-switcher"]');
      await sleep(400);
      const item = await page.$('[data-testid^="win-switcher-"]:not([data-testid="win-switcher-list"])');
      switcher.listed = Boolean(item);
      if (item) {
        await item.click();
        await sleep(1200);
        switcher.restored = await page.evaluate(() => [...document.querySelectorAll("[role=dialog][data-testid^='window-']")]
          .some((w) => getComputedStyle(w).visibility !== "hidden" && w.getBoundingClientRect().width > 0));
      }
    }
  }

  // Menu + nut Dung hieu ung + con tro (chi kich ban fresh co JS)
  let menu = null, pause = null, cursor = null, menuGo = null;
  if (S.extras) {
    await page.evaluate(() => window.scrollTo(0, Math.round(document.scrollingElement.scrollHeight * 0.3)));
    await sleep(600);
    const y0 = await page.evaluate(() => Math.round(scrollY));
    if (S.touch) await page.tap('[data-testid="home-menu-open"]'); else await page.click('[data-testid="home-menu-open"]');
    // Cho vong loang phu kin (may CI cham: transition co the tre) - toi da ~3 giay
    await page.waitForFunction(() => {
      const m = document.querySelector('[data-testid="home-menu"]');
      return [[innerWidth / 2, innerHeight / 2], [8, 8], [8, innerHeight - 8]].every(([x, y]) => m?.contains(document.elementFromPoint(x, y)));
    }, { timeout: 3000, polling: 100 }).catch(() => {});
    await sleep(300);
    const opened = await page.evaluate(() => {
      const m = document.querySelector('[data-testid="home-menu"]');
      const dock = document.querySelector("[data-dock-nav]");
      return {
        open: m?.hasAttribute("data-open"), focusIn: Boolean(m?.contains(document.activeElement)),
        lock: getComputedStyle(document.documentElement).overflow === "hidden",
        dockHidden: dock ? getComputedStyle(dock).visibility === "hidden" : true,
        items: m ? m.querySelectorAll('[data-testid^="home-menu-"]').length : 0,
        cover: [[innerWidth / 2, innerHeight / 2], [8, 8], [8, innerHeight - 8]].every(([x, y]) => Boolean(m?.contains(document.elementFromPoint(x, y)))),
      };
    });
    if (S.touch) await swipe(cdp, 180, 700, 300); else await page.mouse.wheel({ deltaY: 600 });
    await sleep(400);
    const yLocked = await page.evaluate(() => Math.round(scrollY));
    await page.keyboard.press("Escape");
    await sleep(900);
    const closed = await page.evaluate(() => ({
      open: document.querySelector('[data-testid="home-menu"]')?.hasAttribute("data-open"),
      focusBack: document.activeElement?.dataset?.testid === "home-menu-open",
      lock: getComputedStyle(document.documentElement).overflow === "hidden",
      y: Math.round(scrollY),
    }));
    menu = { ...opened, scrollKept: yLocked === y0 && closed.y === y0, closedOk: !closed.open && closed.focusBack && !closed.lock };

    // Nut Dung hieu ung: tat data-fx, noi dung hien du, van cuon duoc; bat lai
    await page.click('[data-testid="home-motion"]');
    await sleep(700);
    pause = await page.evaluate(() => ({
      fx: document.documentElement.dataset.fx || "", motion: document.documentElement.dataset.motion || "",
      hidden: [...document.querySelectorAll("[data-rv]")].filter((el) => Number(getComputedStyle(el).opacity) < 0.99).length,
      sh: document.scrollingElement.scrollHeight,
    }));
    await page.click('[data-testid="home-motion"]');
    await sleep(700);
    pause.back = await page.evaluate(() => document.documentElement.dataset.fx || "");

    if (!S.touch) {
      await page.mouse.move(300, 300);
      await page.mouse.move(420, 360, { steps: 6 });
      await sleep(400);
      cursor = await page.evaluate(() => {
        const c = document.querySelector(".h-cursor");
        const ring = document.querySelector(".h-cursor__ring");
        // Khong gia lap duoc chuot that (pointer: none) -> con tro tuy bien dung la khong bat
        if (!matchMedia("(pointer: fine)").matches) return { skip: "pointer: none", pe: ring ? getComputedStyle(ring).pointerEvents : null };
        const r = ring?.getBoundingClientRect();
        return { shown: c ? getComputedStyle(c).display !== "none" : false, pe: ring ? getComputedStyle(ring).pointerEvents : null,
          near: r ? Math.round(Math.hypot(r.x + r.width / 2 - 420, r.y + r.height / 2 - 360)) : null };
      });
      // Tro vao 1 CTA: vong phong to, CTA van nhan click (con tro khong chan bam)
      if (cursor.shown) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await sleep(500);
        const box = await (await page.$('[data-testid="home-cta-quesang"]'))?.boundingBox();
        if (box) {
          const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
          await page.mouse.move(cx, cy, { steps: 8 });
          // Vong phong to bang chuyen tiep (lerp theo khung hinh): doi toi khi on dinh (toi da ~1,5 giay) thay vi do
          // 1 lan luc 700 ms (runner cham -> do giua chung, 1.18 / 1.44 / 1.61 giua cac lan chay). Nguong giu nguyen.
          let hot = null;
          for (let k = 0; k < 8; k++) {
            await sleep(k ? 120 : 700);
            hot = await page.evaluate((x, y) => {
              const ring = document.querySelector(".h-cursor__ring");
              const cta = document.querySelector('[data-testid="home-cta-quesang"]');
              return { hotScale: Math.round((ring.getBoundingClientRect().width / ring.offsetWidth) * 100) / 100, ctaHit: cta.contains(document.elementFromPoint(x, y)) };
            }, cx, cy);
            if (hot.hotScale > 1.3) break;
          }
          Object.assign(cursor, hot);
        }
      }
    }
    // Chon 1 muc trong menu -> mo dung cua so tien ich
    if (S.touch) await page.tap('[data-testid="home-menu-open"]'); else await page.click('[data-testid="home-menu-open"]');
    await sleep(1600);
    await page.click('[data-testid="home-menu-vang"]');
    await sleep(2500);
    menuGo = await page.evaluate(() => ({
      win: Boolean(document.querySelector("[role=dialog][data-testid='window-tienich']")),
      menuClosed: !document.querySelector('[data-testid="home-menu"]')?.hasAttribute("data-open"),
      lock: getComputedStyle(document.documentElement).overflow === "hidden",
    }));
  }
  await ctx.close();

  const reachedEnd = end.y >= maxScroll - 2;
  const hiddenEnd = end.rv.filter((r) => r.h > 0 && r.op < 0.99).length;
  const fxOn = start.fx === "on";
  const ent = Object.values(enter);
  if (process.env.SMOKE_DEBUG) console.error(S.id, JSON.stringify(enter));
  const visibleRv = ent.filter((e) => e.op <= 0.85 || Math.abs(e.ty) >= 8 || Math.abs(e.wy) >= 8).length;
  const result = {
    id: S.id, vp: `${S.vp.width}x${S.vp.height}`, fx: start.fx || "-", scrollHeight: start.sh, maxScroll,
    landing: start.url, windowsOpen: start.windows, centerWindow: start.centerWindow,
    reached: end.y, reachedEnd, steps, trail: `${trail.slice(0, 3).join(",")}…${trail.slice(-2).join(",")}`,
    loader: loaderEarly ? { ...loaderEarly, gone: loaderLate } : "-",
    reveal: `${visibleRv}/${ent.length}`, hiddenEnd, eclipseStates: ecSet.size, heroParallax: Math.round(titleMin),
    pinScrolled: pinStuck, stepsSeen: [...stepsSeen].sort().join(""), shapes: shapes.size, cardStuck, kMax: Math.round(kMax * 100) / 100,
    stepsVisibleEnd: end.steps.filter((o) => o >= 0.99).length,
    overflowX: ovx, cta: `${cta.total - cta.blocked.length}/${cta.total}`, ctaBlocked: cta.blocked, ...metrics,
    noDock, ...(switcher ? { switcher } : {}),
    ...(menu ? { menu } : {}), ...(pause ? { pause } : {}), ...(cursor ? { cursor } : {}), ...(menuGo ? { menuGo } : {}),
  };

  // Danh gia
  if (!noDock) issues.push("van con Dock");
  if (switcher && !(switcher.present && switcher.listed && switcher.restored)) issues.push(`nut Cua so sai ${JSON.stringify(switcher)}`);
  if (start.centerWindow) issues.push(`cua so ${start.centerWindow} che Sanh khi vao "/"`);
  if (!reachedEnd) issues.push(`khong cuon toi cuoi (${end.y}/${maxScroll})`);
  if (hiddenEnd) issues.push(`${hiddenEnd} khoi chua hien sau khi cuon`);
  if (ovx > 0) issues.push(`tran ngang ${ovx}px`);
  if (cta.blocked.length) issues.push(`CTA khong bam duoc: ${cta.blocked.join(",")}`);
  if (loaderEarly && loaderEarly.present && (loaderEarly.pe !== "none" || !loaderEarly.ctaHit)) issues.push("loader chan bam");
  if (loaderEarly && loaderLate === false) issues.push("loader khong tu tat");
  if (metrics.cls > 0.1) issues.push(`CLS ${metrics.cls}`);
  if ((S.reduced || S.nojs) && fxOn) issues.push("giam chuyen dong / tat JS van bat hieu ung");
  if (S.reduced || S.nojs) {
    if (start.rv.some((r) => r.op < 0.99)) issues.push("noi dung bi an luc dau (reduced / nojs)");
    if (end.steps.some((o) => o < 0.99)) issues.push("buoc 'Một ngày' bi an (reduced / nojs)");
  } else {
    if (!fxOn) issues.push("hieu ung khong bat o che do thuong");
    if (ent.length < 6 || visibleRv < Math.ceil(ent.length * 0.6)) issues.push(`hieu ung reveal kho thay (${visibleRv}/${ent.length})`);
    if (ecSet.size < 8) issues.push(`vat the trung tam it doi (${ecSet.size} trang thai)`);
    if (titleMin > -40) issues.push(`hero parallax qua nhe (${titleMin}px)`);
    if (pinStuck < start.ch * 3) issues.push(`chuong 'Một ngày' khong ghim du (${pinStuck}px)`);
    if (stepsSeen.size < 5) issues.push(`chi thay ${stepsSeen.size}/5 buoc`);
    if (shapes.size < 5) issues.push(`hinh khong bien dang (${shapes.size})`);
    if (cardStuck < 3 || kMax < 0.5) issues.push(`the xep chong khong dinh / lun (stuck ${cardStuck}, k ${kMax})`);
  }
  if (menu) {
    if (!menu.open || !menu.focusIn || !menu.lock || !menu.dockHidden || !menu.cover || menu.items < 5) issues.push(`menu mo sai ${JSON.stringify(menu)}`);
    if (!menu.scrollKept) issues.push("menu khong khoa cuon nen");
    if (!menu.closedOk) issues.push("Esc khong dong menu / khong tra focus / con khoa cuon");
  }
  if (pause && (pause.fx || pause.motion !== "paused" || pause.hidden || pause.back !== "on")) issues.push(`nut Dung hieu ung sai ${JSON.stringify(pause)}`);
  if (cursor && ((!cursor.skip && (!cursor.shown || cursor.near > 24 || !(cursor.hotScale > 1.3) || !cursor.ctaHit)) || cursor.pe !== "none")) issues.push(`con tro tuy bien sai ${JSON.stringify(cursor)}`);
  if (menuGo && (!menuGo.win || !menuGo.menuClosed || menuGo.lock)) issues.push(`chon muc menu khong mo cua so ${JSON.stringify(menuGo)}`);
  result.issues = issues;
  return result;
}

const browser = await launch();
const browserFine = SCENARIOS.some((S) => !S.touch) ? await launch(true) : null;
let failed = 0;
try {
  for (const S of SCENARIOS) {
    let r;
    try { r = await runScenario(S.touch ? browser : browserFine, S); } catch (e) { r = { id: S.id, issues: [`loi chay: ${String(e).slice(0, 200)}`] }; }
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
  await browserFine?.close();
}
console.log(failed ? `${failed}/${SCENARIOS.length} kich ban co van de` : `OK ${SCENARIOS.length}/${SCENARIOS.length} kich ban`);
if (ASSERT && failed) process.exit(1);
