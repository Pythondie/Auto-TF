#!/usr/bin/env node
// Chup bo anh dang cua hang cho 1 app (APP=diejj134 -> ban ?ch=store | APP=tarot -> "Tarot Oi" ?ch=tarot) tu site THAT
// (so lieu / la bai that, khong dung anh gia):
//   phone-*.png   1080x1920 (Google Play: anh chup dien thoai, 9:16)
//   desktop-*.png 1920x1080 (Microsoft Store: anh chup may tinh)
//   feature-graphic.png 1024x500 (Google Play: anh noi bat), icon-512.png (bieu tuong 512x512)
// Dung: APP=tarot CHROME=/usr/bin/google-chrome SITE=https://diejj.vercel.app OUT=store-assets node web/scripts/store-shots.mjs
// Can puppeteer-core (workflow store-assets.yml cai rieng, khong nam trong package.json cua web).
import { mkdir, writeFile } from "node:fs/promises";
import puppeteer from "puppeteer-core";

const SITE = (process.env.SITE || "https://diejj.vercel.app").replace(/\/+$/, "");
const OUT = process.env.OUT || "store-assets";
const CHROME = process.env.CHROME || "/usr/bin/google-chrome";

// Moi app: kenh, danh sach trang (+ thao tac truoc khi chup), anh noi bat, bieu tuong
const PROFILES = {
  diejj134: {
    ch: "store",
    phone: [
      ["01-sanh", "/?ch=store"],
      ["02-gia-vang", "/gia-vang"],
      ["03-ty-gia", "/ty-gia"],
      ["04-lai-suat", "/lai-suat"],
      ["05-ngay-tot", "/?app=huyenhoc&tab=ngaytot"],
      ["06-tarot", "/?app=huyenhoc&tab=tarot"],
      ["07-ghi-chu", "/?app=notes"],
    ],
    desktop: [
      ["01-sanh", "/?ch=store"],
      ["02-gia-vang", "/gia-vang"],
      ["03-ngay-tot", "/?app=huyenhoc&tab=ngaytot"],
      ["04-ty-gia", "/ty-gia"],
    ],
    icon: "/icons/icon-512.png",
    title: "Diejj134",
    lines: ["Giá vàng · Tỷ giá · Lãi suất", "Ngày tốt · Tarot · Kinh Dịch · Ghi chú", "Miễn phí · số liệu ghi rõ nguồn"],
  },
  tarot: {
    ch: "tarot",
    phone: [
      ["01-la-hom-nay", "/tarot?ch=tarot", "daily"],
      ["02-trai-bai-tinh-yeu", "/tarot?ch=tarot", "love"],
      ["03-giai-nghia", "/tarot?ch=tarot", "detail"],
      ["04-y-nghia-78-la", "/tarot?ch=tarot#y-nghia", "meanings"],
    ],
    desktop: [
      ["01-trai-bai", "/tarot?ch=tarot", "love"],
      ["02-y-nghia-78-la", "/tarot?ch=tarot#y-nghia", "meanings"],
    ],
    icon: "/icons/tarot-512.png",
    title: "Tarot Ơi",
    lines: ["Bói bài Tarot 78 lá", "Tình yêu · Công việc · Có / Không", "Lá bài hôm nay · miễn phí"],
  },
};
const APP = process.env.APP || "diejj134";
const PROFILE = PROFILES[APP];
if (!PROFILE) throw new Error(`APP khong hop le: ${APP} (diejj134 | tarot)`);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function shoot(browser, list, viewport, prefix) {
  const page = await browser.newPage();
  // Bo qua huong dan nhap mon + vao ban cua hang tu dau (giong app that mo start_url ?ch=store)
  await page.evaluateOnNewDocument((ch) => {
    try {
      localStorage.setItem("tocvinhuni:onboarding.v1", JSON.stringify("done"));
      sessionStorage.setItem("tocvinhuni:channel", ch);
    } catch { /* bo qua */ }
  }, PROFILE.ch);
  await page.setViewport(viewport);
  for (const [name, path, action] of list) {
    await page.goto(SITE + path, { waitUntil: "networkidle2", timeout: 60_000 });
    await sleep(2500); // so lieu / hieu ung xuat hien xong
    const ch = await page.evaluate(() => document.documentElement.getAttribute("data-ch"));
    if (ch !== PROFILE.ch) throw new Error(`${path}: khong vao duoc kenh ${PROFILE.ch} (data-ch=${ch})`);
    if (action) await act(page, action);
    await page.screenshot({ path: `${OUT}/${prefix}-${name}.png` });
    console.log(`${prefix}-${name}.png <- ${path}`);
    await sleep(1500); // nhe tay voi rate limit (60 trang / phut / IP)
  }
  await page.close();
}

/** Thao tac tren trang Tarot truoc khi chup (rut la hom nay / trai bai tinh yeu / xem giai nghia / mo 78 la). */
async function act(page, action) {
  const click = (sel) => page.evaluate((q) => { const el = document.querySelector(q); el?.scrollIntoView({ block: "center" }); el?.click(); return !!el; }, sel);
  if (action === "daily") {
    await click('[data-testid="tarot-daily-draw"]');
    await sleep(1200);
    await page.evaluate(() => document.querySelector('[data-testid="tarot-daily"]')?.scrollIntoView({ block: "start" }));
    await page.evaluate(() => window.scrollBy(0, -90));
  } else if (action === "love" || action === "detail") {
    await page.evaluate(() => {
      const r = [...document.querySelectorAll('[role="radio"]')].find((b) => b.textContent.includes("Tình yêu"));
      r?.click();
    });
    await sleep(300);
    await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.includes("Xào & rút bài"))?.click());
    await sleep(9000); // chia bai + ban tay lat het cac la
    if (action === "love") {
      await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.includes("Xào & rút bài"))?.scrollIntoView({ block: "start" }));
    } else {
      await page.evaluate(() => document.querySelector("article")?.scrollIntoView({ block: "start" }));
    }
    await page.evaluate(() => window.scrollBy(0, -90));
  } else if (action === "meanings") {
    await page.evaluate(() => document.getElementById("y-nghia")?.scrollIntoView({ block: "start" }));
    await page.evaluate(() => window.scrollBy(0, -90));
  }
  await sleep(800);
}

async function featureGraphic(browser) {
  const page = await browser.newPage();
  await page.setBypassCSP(true);
  await page.setViewport({ width: 1024, height: 500, deviceScaleFactor: 1 });
  await page.goto(`${SITE}/ung-dung`, { waitUntil: "networkidle2", timeout: 60_000 });
  await page.evaluate(({ iconSrc, title, lines }) => {
    document.body.innerHTML = "";
    const el = (tag, css, text) => {
      const n = document.createElement(tag);
      Object.assign(n.style, css);
      if (text) n.textContent = text;
      return n;
    };
    Object.assign(document.documentElement.style, { background: "#000" });
    Object.assign(document.body.style, { margin: "0", background: "radial-gradient(120% 120% at 20% 30%, #2a1236 0%, #0b0610 55%, #000 100%)" });
    const wrap = el("div", { width: "1024px", height: "500px", display: "flex", alignItems: "center", gap: "56px", padding: "0 72px", boxSizing: "border-box", color: "#fff" });
    const icon = el("img", { width: "240px", height: "240px", borderRadius: "48px", boxShadow: "0 20px 60px rgba(0,0,0,.6)" });
    icon.src = iconSrc;
    const text = el("div", { display: "flex", flexDirection: "column", gap: "18px" });
    text.append(
      el("div", { fontFamily: "'Cormorant Garamond Variable', serif", fontSize: "88px", fontWeight: "600", lineHeight: "1" }, title),
      el("div", { fontFamily: "'Inter Variable', sans-serif", fontSize: "30px", color: "#f3e3b5", lineHeight: "1.3" }, lines[0]),
      el("div", { fontFamily: "'Inter Variable', sans-serif", fontSize: "26px", color: "#d6d3d1", lineHeight: "1.3" }, lines[1]),
      el("div", { fontFamily: "'Inter Variable', sans-serif", fontSize: "20px", color: "#a8a29e" }, lines[2]),
    );
    wrap.append(icon, text);
    document.body.append(wrap);
  }, { iconSrc: PROFILE.icon, title: PROFILE.title, lines: PROFILE.lines });
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode().catch(() => {}))]));
  await sleep(500);
  await page.screenshot({ path: `${OUT}/feature-graphic.png` });
  console.log("feature-graphic.png");
  await page.close();
}

await mkdir(OUT, { recursive: true });
const icon = await fetch(`${SITE}${PROFILE.icon}`);
if (!icon.ok) throw new Error(`icon-512.png: HTTP ${icon.status}`);
await writeFile(`${OUT}/icon-512.png`, Buffer.from(await icon.arrayBuffer()));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--no-sandbox", "--disable-gpu", "--lang=vi-VN", "--hide-scrollbars"],
});
try {
  await shoot(browser, PROFILE.phone, { width: 405, height: 720, deviceScaleFactor: 8 / 3, isMobile: true, hasTouch: true }, "phone");
  await shoot(browser, PROFILE.desktop, { width: 1920, height: 1080, deviceScaleFactor: 1 }, "desktop");
  await featureGraphic(browser);
} finally {
  await browser.close();
}
