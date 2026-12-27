// Kiem tra pheu kiem tien tren production sau moi lan deploy (job http-check): do luong /api/ev nhan su kien,
// bao cao /api/admin/metrics chi admin. Goi API giong trinh duyet: lay CSRF tu /api/session, ky HMAC tung request.
// Dung: node web/scripts/funnel-smoke.mjs https://diejj.vercel.app
import { createHmac, randomBytes } from "node:crypto";

const site = String(process.argv[2] || process.env.SITE_URL || "").replace(/\/+$/, "");
if (!site) { console.error("Thieu SITE_URL"); process.exit(2); }
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36";
const BASE = { "user-agent": UA, "x-requested-with": "AutoTF-Dashboard", "sec-fetch-site": "same-origin" };
const ok = [];
const bad = [];
const check = (cond, label) => (cond ? ok : bad).push(label);

const s = await fetch(`${site}/api/session`, { headers: BASE });
const csrf = (await s.json().catch(() => ({}))).csrfToken || "";
const cookie = (s.headers.getSetCookie?.() || []).map((c) => c.split(";")[0]).join("; ");
check(s.ok && csrf, `/api/session cap CSRF (${s.status})`);

async function post(path, body) {
  const ts = Date.now();
  const nonce = randomBytes(16).toString("base64url");
  const sig = createHmac("sha256", csrf).update(`POST\n${path}\n${ts}\n${nonce}`).digest("base64url");
  const res = await fetch(`${site}${path}`, {
    method: "POST",
    headers: { ...BASE, "content-type": "application/json", cookie, "x-csrf-token": csrf, "x-atf-sig": sig, "x-atf-ts": String(ts), "x-atf-nonce": nonce },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

// 1) Do luong: lo rong (khong lam sai so lieu) -> 204
const ev = await post("/api/ev", { e: [] });
check(ev.status === 204, `/api/ev nhan su kien (${ev.status})`);
// 2) Bao cao chi admin
const adm = await fetch(`${site}/api/admin/metrics`, { headers: BASE });
check(adm.status === 401, `/api/admin/metrics chi admin (${adm.status})`);
const tk = await fetch(`${site}/thong-ke`, { headers: { "user-agent": UA } });
const tkHtml = await tk.text();
check(tk.ok && tkHtml.includes("chỉ dành cho quản trị viên"), `/thong-ke an so lieu voi khach (${tk.status})`);

// 3) Waitlist: gui 1 email KIEM THU (dem rieng, khong tinh vao so that) -> doc lai so dem tu phan hoi
const wl = await post("/api/waitlist", { source: "aiviet-premium", email: "smoke@kiem-thu.diejj.vercel.app", plan: "thang" });
check(wl.status === 200 && wl.data.ok && (wl.data.stats?.test || 0) >= 1, `/api/waitlist ghi nhan email test (${wl.status}, test=${wl.data.stats?.test ?? "?"}, that=${wl.data.stats?.total ?? "?"})`);
const wlBad = await post("/api/waitlist", { source: "aiviet-premium", email: "khong-phai-email", plan: "thang" });
check(wlBad.status === 400, `/api/waitlist tu choi email sai (${wlBad.status})`);

console.log(ok.map((x) => `✓ ${x}`).join("\n"));
if (bad.length) {
  console.log(bad.map((x) => `✗ ${x}`).join("\n"));
  console.log(`::error title=Funnel smoke::${bad.join(" | ")}`);
  process.exit(1);
}
console.log(`::notice title=Funnel smoke::${ok.join(" | ")}`);
