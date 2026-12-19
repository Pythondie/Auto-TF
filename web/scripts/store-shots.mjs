#!/usr/bin/env node
// Chup bo anh dang cua hang cho app Diejj134 (ban cua hang ?ch=store) tu site THAT (so lieu that, khong dung anh gia):
//   phone-*.png   1080x1920 (Google Play: anh chup dien thoai, 9:16)
//   desktop-*.png 1920x1080 (Microsoft Store: anh chup may tinh)
//   feature-graphic.png 1024x500 (Google Play: anh noi bat), icon-512.png (bieu tuong 512x512)
// Dung: CHROME=/usr/bin/google-chrome SITE=https://diejj.vercel.app OUT=store-assets node web/scripts/store-shots.mjs
// Can puppeteer-core (workflow store-assets.yml cai rieng, khong nam trong package.json cua web).
import { mkdir, writeFile } from "node:fs/promises";
import puppeteer from "puppeteer-core";

const SITE = (process.env.SITE || "https://diejj.vercel.app").replace(/\/+$/, "");
const OUT = process.env.OUT || "store-assets";
const CHROME = process.env.CHROME || "/usr/bin/google-chrome";

const PHONE = [
  ["01-sanh", "/?ch=store"],
  ["02-gia-vang", "/gia-vang"],
  ["03-ty-gia", "/ty-gia"],
  ["04-lai-suat", "/lai-suat"],
  ["05-ngay-tot", "/?app=huyenhoc&tab=ngaytot"],
  ["06-tarot", "/?app=huyenhoc&tab=tarot"],
  ["07-ghi-chu", "/?app=notes"],
];
const DESKTOP = [
  ["01-sanh", "/?ch=store"],
  ["02-gia-vang", "/gia-vang"],
  ["03-ngay-tot", "/?app=huyenhoc&tab=ngaytot"],
  ["04-ty-gia", "/ty-gia"],
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function shoot(browser, list, viewport, prefix) {
  const page = await browser.newPage();
  // Bo qua huong dan nhap mon + vao ban cua hang tu dau (giong app that mo start_url ?ch=store)
  await page.evaluateOnNewDocument(() => {
    try {
      localStorage.setItem("tocvinhuni:onboarding.v1", JSON.stringify("done"));
      sessionStorage.setItem("tocvinhuni:channel", "store");
    } catch { /* bo qua */ }
  });
  await page.setViewport(viewport);
  for (const [name, path] of list) {
    await page.goto(SITE + path, { waitUntil: "networkidle2", timeout: 60_000 });
    await sleep(2500); // so lieu / hieu ung xuat hien xong
    const ch = await page.evaluate(() => document.documentElement.getAttribute("data-ch"));
    if (ch !== "store") throw new Error(`${path}: khong vao duoc ban cua hang (data-ch=${ch})`);
    await page.screenshot({ path: `${OUT}/${prefix}-${name}.png` });
    console.log(`${prefix}-${name}.png <- ${path}`);
    await sleep(1500); // nhe tay voi rate limit (60 trang / phut / IP)
  }
  await page.close();
}

async function featureGraphic(browser) {
  const page = await browser.newPage();
  await page.setBypassCSP(true);
  await page.setViewport({ width: 1024, height: 500, deviceScaleFactor: 1 });
  await page.goto(`${SITE}/ung-dung`, { waitUntil: "networkidle2", timeout: 60_000 });
  await page.evaluate(() => {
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
    icon.src = "/icons/icon-512.png";
    const text = el("div", { display: "flex", flexDirection: "column", gap: "18px" });
    text.append(
      el("div", { fontFamily: "'Cormorant Garamond Variable', serif", fontSize: "88px", fontWeight: "600", lineHeight: "1" }, "Diejj134"),
      el("div", { fontFamily: "'Inter Variable', sans-serif", fontSize: "30px", color: "#f3e3b5", lineHeight: "1.3" }, "Giá vàng · Tỷ giá · Lãi suất"),
      el("div", { fontFamily: "'Inter Variable', sans-serif", fontSize: "26px", color: "#d6d3d1", lineHeight: "1.3" }, "Ngày tốt · Tarot · Kinh Dịch · Ghi chú"),
      el("div", { fontFamily: "'Inter Variable', sans-serif", fontSize: "20px", color: "#a8a29e" }, "Miễn phí · số liệu ghi rõ nguồn"),
    );
    wrap.append(icon, text);
    document.body.append(wrap);
  });
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode().catch(() => {}))]));
  await sleep(500);
  await page.screenshot({ path: `${OUT}/feature-graphic.png` });
  console.log("feature-graphic.png");
  await page.close();
}

await mkdir(OUT, { recursive: true });
const icon = await fetch(`${SITE}/icons/icon-512.png`);
if (!icon.ok) throw new Error(`icon-512.png: HTTP ${icon.status}`);
await writeFile(`${OUT}/icon-512.png`, Buffer.from(await icon.arrayBuffer()));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--no-sandbox", "--disable-gpu", "--lang=vi-VN", "--hide-scrollbars"],
});
try {
  await shoot(browser, PHONE, { width: 405, height: 720, deviceScaleFactor: 8 / 3, isMobile: true, hasTouch: true }, "phone");
  await shoot(browser, DESKTOP, { width: 1920, height: 1080, deviceScaleFactor: 1 }, "desktop");
  await featureGraphic(browser);
} finally {
  await browser.close();
}
