// Kiem thu dau-cuoi tien ich An danh trong Chrome THAT (chay tren GitHub Actions: .github/workflows/extension-e2e.yml).
// Khong goi TikTok / Instagram that: may chu HTTPS gia (chung chi tu ky) + --host-resolver-rules tro www.tiktok.com,
// www.instagram.com, mcs.tiktokv.com ve 127.0.0.1 -> content script cua tien ich chay nhu tren trang that.
// Kiem: chan bao "da xem" (fetch + XHR khong toi may chu, XHR van "xong"), API khac di qua, link sach, popup khong loi,
// khong luu gi vao storage.local, bo chan theo doi (DNR) bat / tat theo cong tac.
// Chay: CHROME=/duong/dan/chrome node tests/e2e/extension-e2e.mjs  (Node >= 22.18 de nap .ts; can puppeteer-core, openssl, unzip)
/* global chrome -- chrome.* chi chay ben trong service worker cua tien ich (sw.evaluate) */
import https from "node:https";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";

const WEB = resolve(new URL("../..", import.meta.url).pathname);
const PORT = 8443;
const dir = mkdtempSync(join(tmpdir(), "td-e2e-"));
// Nap DUNG file .zip nguoi dung tai ve (/tai-ve/an-danh-trongdai.zip) – co ca icon sinh luc dong goi.
const { buildExtension } = await import(join(WEB, "lib/extension-pack.ts"));
const EXT = join(dir, "ext");
mkdirSync(EXT);
writeFileSync(join(dir, "ext.zip"), buildExtension(WEB, "https://diejj.vercel.app/an-danh").zip);
execFileSync("unzip", ["-q", join(dir, "ext.zip"), "-d", EXT]);
execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", join(dir, "k.pem"), "-out", join(dir, "c.pem"), "-days", "1",
  "-subj", "/CN=www.tiktok.com", "-addext", "subjectAltName=DNS:www.tiktok.com,DNS:www.instagram.com,DNS:mcs.tiktokv.com,DNS:chat.zalo.me"], { stdio: "ignore" });

const TT_PAGE = `<!doctype html><html><head><title>TikTok (gia)</title></head><body>
<div data-e2e="recommend-list-item-container"><a href="/@bep.nha/video/7428123456789012345">bep</a><video id="v" muted width="300" height="500"></video></div>
<script>
window.__r = {};
(async () => {
  window.__r.story = await fetch("/api/story/view/?aid=1", { method: "POST", body: "" }).then((r) => r.text(), (e) => "ERR " + e);
  window.__r.list = await fetch("/api/item_list/?x=1").then((r) => r.text(), (e) => "ERR " + e);
  const x = new XMLHttpRequest();
  x.open("POST", "/api/item/stats/");
  window.__r.xhr = await new Promise((res) => { x.onload = () => res("load " + x.status + " " + x.responseText); setTimeout(() => res("TIMEOUT"), 4000); x.send("a=1"); });
  window.__r.done = true;
})();
window.__tracker = () => fetch("https://mcs.tiktokv.com/v1/list", { method: "POST", body: "{}", mode: "no-cors" }).then(() => "ok", (e) => "blocked " + e);
</script></body></html>`;
const IG_PAGE = `<!doctype html><html><head><title>Instagram (gia)</title></head><body>
<a id="l" href="https://l.instagram.com/?u=https%3A%2F%2Fexample.com%2Fa%3Futm_source%3Dx%26k%3D1&e=1">link</a>
<script>
window.__r = {};
(async () => {
  window.__r.seen = await fetch("/api/graphql", { method: "POST", body: "fb_api_req_friendly_name=PolarisStoriesV3SeenMutation&variables=%7B%7D" }).then((r) => r.text());
  window.__r.feed = await fetch("/api/graphql", { method: "POST", body: "fb_api_req_friendly_name=PolarisFeedQuery" }).then((r) => r.text());
  // v1.6: ten truy van CHI o header; tin nhan "da doc" (bat san); "da doc" gui tu SharedWorker
  window.__r.hdr = await fetch("/api/graphql?h=story", { method: "POST", headers: { "X-FB-Friendly-Name": "PolarisStoriesV3SeenMutation" }, body: "doc_id=1" }).then((r) => r.text());
  window.__r.dm = await fetch("/api/graphql?h=dm", { method: "POST", headers: { "X-FB-Friendly-Name": "useIGDMarkThreadAsReadMutation" }, body: "doc_id=2" }).then((r) => r.text());
  window.__r.send = await fetch("/api/graphql?h=send", { method: "POST", headers: { "X-FB-Friendly-Name": "IGDSendTextMessageMutation" }, body: "doc_id=3" }).then((r) => r.text());
  window.__r.worker = await new Promise((res) => {
    try {
      const w = new SharedWorker("/static_resources/webworker/init_script/w.js");
      w.port.onmessage = (e) => res(String(e.data));
      w.port.start();
      setTimeout(() => res("TIMEOUT"), 4000);
    } catch (e) { res("ERR " + e); }
  });
  window.__r.done = true;
})();
</script></body></html>`;

const WORKER_JS = `onconnect = (e) => {
  const p = e.ports[0];
  Promise.all([
    fetch("/api/graphql?w=read", { method: "POST", headers: { "X-FB-Friendly-Name": "useIGDMarkThreadAsReadValidationMutation" }, body: "doc_id=1" }).then((r) => r.text()),
    fetch("/api/graphql?w=sync", { method: "POST", headers: { "X-FB-Friendly-Name": "IGDThreadListQuery" }, body: "doc_id=2" }).then((r) => r.text()),
  ]).then((a) => p.postMessage(a.join("|")), (err) => p.postMessage("ERR " + err));
};`;
const ZALO_PAGE = `<!doctype html><html><head><title>Zalo (gia)</title></head><body><script>
window.__r = {};
(async () => {
  const go = (u) => fetch(u, { method: "POST", body: "a=1" }).then((r) => r.text(), (e) => "blocked " + e);
  window.__r.seen = await go("/api/message/seenv2?zpw_ver=1");
  window.__r.gseen = await go("/api/group/seenv2?zpw_ver=1");
  window.__r.typing = await go("/api/message/typing?zpw_ver=1");
  window.__r.sms = await go("/api/message/sms?zpw_ver=1");
  window.__r.done = true;
})();
</script></body></html>`;

const hits = [];
const server = https.createServer({ key: readFileSync(join(dir, "k.pem")), cert: readFileSync(join(dir, "c.pem")) }, (req, res) => {
  req.resume();
  req.on("end", () => {
    const host = String(req.headers.host || "").replace(/:\d+$/, "");
    hits.push(`${host} ${req.method} ${req.url}`);
    res.setHeader("access-control-allow-origin", "*");
    if (req.url.includes("/webworker/")) {
      res.setHeader("content-type", "text/javascript");
      return res.end(WORKER_JS);
    }
    if (req.url.startsWith("/api/") || host === "mcs.tiktokv.com") {
      res.setHeader("content-type", "application/json");
      return res.end('{"real":true}');
    }
    res.setHeader("content-type", "text/html; charset=utf-8");
    res.end(host === "www.instagram.com" ? IG_PAGE : host === "chat.zalo.me" ? ZALO_PAGE : TT_PAGE);
  });
});
await new Promise((r) => server.listen(PORT, "127.0.0.1", r));

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME,
  headless: true,
  pipe: true,
  enableExtensions: [EXT],
  args: [
    "--no-sandbox", "--disable-gpu", "--ignore-certificate-errors",
    `--host-resolver-rules=MAP www.tiktok.com 127.0.0.1:${PORT}, MAP www.instagram.com 127.0.0.1:${PORT}, MAP mcs.tiktokv.com 127.0.0.1:${PORT}, MAP chat.zalo.me 127.0.0.1:${PORT}`,
  ],
});
const fails = [];
const check = (name, fn) => {
  try {
    fn();
    console.log("ok   " + name);
  } catch (e) {
    fails.push(name);
    const msg = String(e.message).split("\n").slice(0, 6).join(" | ");
    console.log("FAIL " + name + "\n     " + msg);
    if (process.env.GITHUB_ACTIONS) console.log("::error::" + name + " — " + msg.slice(0, 600));
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  const swTarget = await browser.waitForTarget((t) => t.type() === "service_worker" && t.url().endsWith("/background.js"), { timeout: 15000 });
  const extId = new URL(swTarget.url()).host;
  const sw = await swTarget.worker();

  async function open(host) {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`https://${host}/`, { waitUntil: "load" });
    await page.waitForFunction(() => window.__r && window.__r.done, { timeout: 10000 });
    return { page, errors, r: await page.evaluate(() => window.__r) };
  }

  const tt = await open("www.tiktok.com");
  check("TikTok: hook.js chay trong trang (world MAIN)", () => assert.equal(Boolean(tt.r) && (tt.r.story || "").includes("status_code"), true));
  check("TikTok: POST story/view bi chan, tra JSON thanh cong gia", () => assert.deepEqual(JSON.parse(tt.r.story), { status_code: 0, statusCode: 0, status_msg: "" }));
  check("TikTok: XHR item/stats bi chan nhung van 'xong' (khong treo)", () => assert.match(tt.r.xhr, /^load 200 \{"status_code":0/));
  check("TikTok: API khac (item_list) van toi may chu", () => assert.equal(tt.r.list, '{"real":true}'));
  check("TikTok: may chu KHONG nhan story/view, item/stats", () => assert.deepEqual(hits.filter((h) => /story\/view|item\/stats/.test(h)), []));
  await sleep(1500);
  check("TikTok: khong loi trang", () => assert.deepEqual(tt.errors, []));
  const hasHost = await tt.page.evaluate(() => Boolean(document.getElementById("td-an-danh")));
  check("TikTok: tiktok.js chen khung cong cu (an, khong nut noi mac dinh)", () => assert.equal(hasHost, true));

  const tracker1 = await tt.page.evaluate(() => window.__tracker());
  check("Chan theo doi TAT (mac dinh): mcs.tiktokv.com van gui", () => assert.equal(tracker1, "ok"));
  await sw.evaluate(() => chrome.storage.sync.set({ blockTrackers: true }));
  await sleep(1200);
  const rs = await sw.evaluate(() => chrome.declarativeNetRequest.getEnabledRulesets());
  check("Bat 'Chan theo doi' -> bo luat trackers duoc bat", () => assert.ok(rs.includes("trackers"), JSON.stringify(rs)));
  const tracker2 = await tt.page.evaluate(() => window.__tracker());
  check("Chan theo doi BAT: mcs.tiktokv.com bi chan", () => assert.match(tracker2, /^blocked/));
  await sw.evaluate(() => chrome.storage.sync.set({ paused: true }));
  await sleep(1200);
  const rsPaused = await sw.evaluate(() => chrome.declarativeNetRequest.getEnabledRulesets());
  check("Tam tat -> bo luat trackers tat", () => assert.ok(!rsPaused.includes("trackers"), JSON.stringify(rsPaused)));
  await sw.evaluate(() => chrome.storage.sync.set({ paused: false, blockTrackers: false }));

  const ig = await open("www.instagram.com");
  const toastText = () => ig.page.evaluate(() => {
    const el = document.querySelector("[data-td-toast]");
    return el ? el.textContent : "";
  });
  const t0 = await toastText();
  check("Thong bao: xem story Instagram -> hien 'da chan bao da xem story Instagram'", () => assert.match(t0, /story Instagram/));
  await sleep(3400);
  const t1 = await toastText();
  check("Thong bao: tu bien mat sau vai giay", () => assert.equal(t1, ""));
  await sleep(1200); // qua khoang chong hien don
  await ig.page.evaluate(() => {
    for (const r of ["ig-msg", "fb-msg", "tt-stats", "react-cancel"]) document.dispatchEvent(new CustomEvent("tdandanh:blocked", { detail: r }));
    document.dispatchEvent(new CustomEvent("tdandanh:leak", { detail: "facebook" }));
  });
  await sleep(400);
  const t2 = await toastText();
  check("Thong bao: tin nhan / thong ke / huy tha cam xuc -> KHONG hien", () => assert.equal(t2, ""));
  await ig.page.evaluate(() => document.dispatchEvent(new CustomEvent("tdandanh:blocked", { detail: "fb-story" })));
  await sleep(300);
  const t3 = await toastText();
  check("Thong bao: story Facebook van hien", () => assert.match(t3, /story Facebook/));
  check("Instagram: SeenMutation bi chan (tra gia)", () => assert.equal(ig.r.seen, '{"data":{},"status":"ok"}'));
  check("Instagram: truy van khac van gui", () => assert.equal(ig.r.feed, '{"real":true}'));
  const FAKE = '{"data":{},"status":"ok"}';
  check("v1.6 Instagram: ten truy van CHI o header X-FB-Friendly-Name -> van chan story", () => assert.equal(ig.r.hdr, FAKE));
  check("v1.6 Instagram: tin nhan 'da doc' bi chan ngay mac dinh, gui tin van di", () => {
    assert.equal(ig.r.dm, FAKE);
    assert.equal(ig.r.send, '{"real":true}');
  });
  check("v1.6 Instagram: 'da doc' gui tu SharedWorker bi chan, truy van khac trong worker van di", () => assert.equal(ig.r.worker, FAKE + '|{"real":true}'));
  check("v1.6 Instagram: may chu KHONG nhan h=story, h=dm, w=read", () => assert.deepEqual(hits.filter((h) => /h=story|h=dm|w=read/.test(h)), []));
  const visHome = await ig.page.evaluate(() => document.hidden);
  check("v1.6 Instagram trang chu: trang thai tab that", () => assert.equal(visHome, false));
  const dmPage = await browser.newPage();
  await dmPage.goto("https://www.instagram.com/direct/inbox/", { waitUntil: "load" });
  await dmPage.waitForFunction(() => window.__r && window.__r.done, { timeout: 10000 });
  const vis = await dmPage.evaluate(() => [document.hidden, document.visibilityState, document.hasFocus()]);
  check("v1.6 Instagram /direct: trang tuong tab dang an -> khong danh dau da doc", () => assert.deepEqual(vis, [true, "hidden", false]));
  await dmPage.close();
  const clean = await ig.page.evaluate(() => {
    const a = document.getElementById("l");
    a.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    return a.getAttribute("href");
  });
  check("Instagram: link sach (bo l.instagram.com + utm)", () => assert.equal(clean, "https://example.com/a?k=1"));
  check("Instagram: khong loi trang", () => assert.deepEqual(ig.errors, []));

  // v1.5: phong to anh (social.js, world ISOLATED) – Ctrl 2 lan khi dua chuot vao anh -> anh lon nhat trong srcset
  await sw.evaluate(() => chrome.storage.sync.set({ zoomImg: true }));
  await sleep(400);
  await ig.page.evaluate(() => {
    const img = document.createElement("img");
    img.id = "zoomme";
    img.width = 200;
    img.height = 200;
    img.style.cssText = "position:fixed;left:0;top:0;display:block";
    img.setAttribute("srcset", "https://www.instagram.com/img/a.jpg 320w, https://www.instagram.com/img/b.jpg 1080w");
    img.src = "https://www.instagram.com/img/a.jpg";
    document.body.appendChild(img);
  });
  await ig.page.mouse.move(60, 60);
  await ig.page.keyboard.press("Control");
  await sleep(80);
  await ig.page.keyboard.press("Control");
  await sleep(300);
  const zoomed = await ig.page.evaluate(() => {
    const img = document.querySelector('[role="dialog"] img');
    return img ? img.getAttribute("src") : "";
  });
  check("Phong to anh: Ctrl x2 -> mo anh lon nhat (1080w)", () => assert.equal(zoomed, "https://www.instagram.com/img/b.jpg"));
  await ig.page.keyboard.press("Escape");
  await sleep(150);
  const closed = await ig.page.evaluate(() => !document.querySelector('[role="dialog"] img'));
  check("Phong to anh: Esc dong", () => assert.equal(closed, true));
  await sw.evaluate(() => chrome.storage.sync.set({ zoomImg: false }));

  // v1.6: Zalo Web – bat san "da xem" + "dang soan", chan bang declarativeNetRequest (khong can quyen doc trang Zalo)
  const zr = await sw.evaluate(async () => (await chrome.declarativeNetRequest.getSessionRules()).map((r) => r.id));
  check("Zalo: mac dinh co luat chan da xem / dang soan (1-1 + nhom, 2 may chu)", () => assert.deepEqual(zr.sort(), [9101, 9102, 9103, 9104, 9105, 9106, 9107, 9108]));
  const zl = await open("chat.zalo.me");
  check("Zalo: seenv2 (1-1, nhom) + typing bi chan, gui tin van di", () => {
    assert.match(zl.r.seen, /^blocked/);
    assert.match(zl.r.gseen, /^blocked/);
    assert.match(zl.r.typing, /^blocked/);
    assert.equal(zl.r.sms, '{"real":true}');
  });
  check("Zalo: may chu KHONG nhan seenv2 / typing", () => assert.deepEqual(hits.filter((h) => /seenv2|typing/.test(h)), []));
  await zl.page.close();
  await sw.evaluate(() => chrome.storage.sync.set({ zaloDelivered: true }));
  await sleep(800);
  const zrd = await sw.evaluate(async () => (await chrome.declarativeNetRequest.getSessionRules()).length);
  check("Zalo: bat 'da nhan' -> them 6 luat", () => assert.equal(zrd, 14));
  await sw.evaluate(() => chrome.storage.sync.set({ zaloSeen: false, zaloTyping: false, zaloDelivered: false }));
  await sleep(800);
  const zr2 = await sw.evaluate(async () => (await chrome.declarativeNetRequest.getSessionRules()).length);
  check("Zalo: tat -> go luat", () => assert.equal(zr2, 0));
  const perms = await sw.evaluate(async () => (await chrome.permissions.getAll()).origins);
  check("Zalo: khong tu xin quyen *.zalo.me luc cai", () => assert.ok(!perms.some((o) => o.includes("zalo")), JSON.stringify(perms)));

  const pp = await browser.newPage();
  const popupErrors = [];
  pp.on("pageerror", (e) => popupErrors.push(e.message));
  pp.on("console", (m) => { if (m.type() === "error") popupErrors.push(m.text()); });
  await pp.goto(`chrome-extension://${extId}/popup.html`, { waitUntil: "load" });
  await sleep(800);
  const popupText = await pp.evaluate(() => document.body.innerText);
  check("Popup: mo khong loi", () => assert.deepEqual(popupErrors, []));
  check("Popup: cong tac thong bao ghi ro 'vai giay khi xem story'", () => assert.match(popupText, /Thông báo vài giây khi xem story ẩn danh/));
  check("Popup: co dong 'Khong luu dau vet', khong con bo dem", () => {
    assert.match(popupText, /Không lưu dấu vết/);
    assert.doesNotMatch(popupText, /lần đã chặn|Đặt lại bộ đếm|đã xem TikTok hôm nay/);
  });
  await pp.click("#igStory");
  await sleep(300);
  const synced = await sw.evaluate(() => chrome.storage.sync.get("igStory"));
  check("Popup: gat cong tac -> luu vao storage.sync", () => assert.equal(synced.igStory, false));
  await sw.evaluate(() => chrome.storage.sync.set({ igStory: true }));
  await sleep(400);
  const live = await pp.evaluate(() => document.getElementById("igStory").checked);
  check("Popup: doi cai dat o noi khac -> cong tac cap nhat ngay", () => assert.equal(live, true));

  const local = await sw.evaluate(() => chrome.storage.local.get(null));
  check("Khong luu dau vet: storage.local rong sau khi dung", () => assert.deepEqual(local, {}));
  const cmds = await sw.evaluate(async () => (await chrome.commands.getAll()).map((c) => c.name));
  check("Phim tat dang ky du", () => assert.ok(cmds.includes("toggle-anon") && cmds.includes("tt-tools"), JSON.stringify(cmds)));
} catch (e) {
  fails.push("loi chay kiem thu: " + e.message);
  console.log("FAIL " + e.stack);
  if (process.env.GITHUB_ACTIONS) console.log("::error::loi chay kiem thu — " + String(e.stack).split("\n").slice(0, 4).join(" | ").slice(0, 600));
} finally {
  await browser.close().catch(() => {});
  server.close();
}
console.log(fails.length ? `\n${fails.length} muc loi` : "\nTat ca dat");
if (process.env.GITHUB_ACTIONS && !fails.length) console.log("::notice::Extension e2e: tat ca dat");
process.exit(fails.length ? 1 : 0);
