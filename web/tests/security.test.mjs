// Kiem thu bao mat (Task 35): thu hoi phien phia server + gan phien voi ho trinh duyet, chong SSRF qua IPv6 nhung
// IPv4, chong open redirect khi chuyen ve ten mien chinh thuc, dang nhap Telegram co "khop ma so" (chong lua gui
// link dang nhap ho) va rut gon bao cao vi pham CSP (khong log token trong URL).
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

process.env.GH_PAT = "test-pat-security";
process.env.TELEGRAM_BOT_TOKEN = "123:test-bot";
delete process.env.SESSION_SECRET;

// Ban THAT cua lib/server.js va lib/fetcher.js (loader mac dinh thay bang mock)
const server = await import(new URL("../lib/server.js?real", import.meta.url).href);
const { isBlockedIp, checkUrl } = await import(new URL("../lib/fetcher.js?real", import.meta.url).href);
const store = await import("../lib/session-store.js");
const { officialRedirectUrl } = await import("../lib/site.js");
const members = await import("../lib/members.js");
const { summarizeCspReports, cleanReportUrl } = await import("../lib/csp-report.js");
const { sqlite } = await import("./mocks/db.mjs");

const CHROME_WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const CHROME_WIN_NEXT = CHROME_WIN.replace("Chrome/140.0.0.0", "Chrome/142.0.7444.12");
const FIREFOX_WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0";
const CHROME_ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";

/** Request toi gian giong NextRequest: cookies.get + headers. */
function req(cookie, ua) {
  const headers = new Headers(ua == null ? {} : { "user-agent": ua });
  return { headers, cookies: { get: (name) => (name === server.SESSION_COOKIE && cookie ? { value: cookie } : undefined) } };
}
const adminCookie = (ua, extra = {}) => server.sign({ t: "session", role: server.ROLE_ADMIN, ...server.sessionClaims(req(null, ua), 3600), ...extra });

beforeEach(() => {
  store.__resetSessionStore();
  try {
    sqlite.exec("DELETE FROM revoked_sessions; DELETE FROM security_state;");
  } catch { /* bang chua tao */ }
});

// ---------------------------------------------------------------------------- gan phien voi ho trinh duyet
test("Phien: cookie hop le dung tren chinh trinh duyet do, ke ca khi trinh duyet cap nhat phien ban", async () => {
  const c = adminCookie(CHROME_WIN);
  assert.equal(server.readSession(req(c, CHROME_WIN))?.role, "admin");
  assert.equal(server.readSession(req(c, CHROME_WIN_NEXT))?.role, "admin");
  assert.equal(await server.roleOf(req(c, CHROME_WIN)), "admin");
  assert.equal(await server.requireAdmin(req(c, CHROME_WIN)), null);
});

test("Phien: cookie bi trom dem sang trinh duyet / he dieu hanh khac hoac bo header User-Agent -> bi tu choi", async () => {
  const c = adminCookie(CHROME_WIN);
  assert.equal(server.readSession(req(c, FIREFOX_WIN)), null);
  assert.equal(server.readSession(req(c, CHROME_ANDROID)), null);
  assert.equal(server.readSession(req(c, null)), null, "bo header UA khong duoc lach kiem tra");
  assert.equal(await server.roleOf(req(c, FIREFOX_WIN)), "guest");
  assert.equal((await server.requireAdmin(req(c, FIREFOX_WIN)))?.status, 401);
});

test("Phien: cookie cu (truoc ban nay, khong co claim ua) van dung toi khi het han", () => {
  const legacy = server.sign({ t: "session", role: "admin", sid: "legacy-sid", exp: Math.floor(Date.now() / 1000) + 600 });
  assert.equal(server.readSession(req(legacy, FIREFOX_WIN))?.role, "admin");
});

test("Phien: chu ky sai / het han / sai loai token -> null", () => {
  const c = adminCookie(CHROME_WIN);
  assert.equal(server.readSession(req(`${c.slice(0, -2)}xx`, CHROME_WIN)), null);
  assert.equal(server.readSession(req(server.sign({ t: "session", role: "admin", exp: 1 }), CHROME_WIN)), null);
  assert.equal(server.readSession(req(server.sign({ t: "csrf", role: "admin", exp: 9e9 }), CHROME_WIN)), null);
  assert.equal(server.readSession(req(server.sign({ t: "session", role: "root", exp: 9e9 }), CHROME_WIN)), null);
});

test("uaFamily: gop theo trinh duyet + nhom he dieu hanh, bo qua so phien ban", () => {
  assert.equal(server.uaFamily(CHROME_WIN), "chrome/windows");
  assert.equal(server.uaFamily(CHROME_WIN_NEXT), "chrome/windows");
  assert.equal(server.uaFamily(FIREFOX_WIN), "firefox/windows");
  assert.equal(server.uaFamily(CHROME_ANDROID), "chrome/unix");
  assert.equal(server.uaFamily("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/140 Safari/537.36 Edg/140.0"), "edge/windows");
  assert.equal(server.uaFamily(""), "other/other");
});

// ---------------------------------------------------------------------------- thu hoi phien
test("Thu hoi: dang xuat 1 phien -> chinh cookie do het hieu luc, phien khac khong anh huong", async () => {
  const a = adminCookie(CHROME_WIN);
  const b = adminCookie(CHROME_WIN);
  await store.revokeSession(server.readSession(req(a, CHROME_WIN)));
  assert.equal(await server.activeSession(req(a, CHROME_WIN)), null);
  assert.equal((await server.requireAdmin(req(a, CHROME_WIN)))?.status, 401);
  assert.equal((await server.activeSession(req(b, CHROME_WIN)))?.role, "admin");
});

test("Thu hoi: luu tren Turso -> instance khac (bo nho rieng trong) van thay phien da bi thu hoi", async () => {
  const a = adminCookie(CHROME_WIN);
  await store.revokeSession(server.readSession(req(a, CHROME_WIN)));
  store.__resetSessionStore(); // gia lap instance serverless khac
  assert.equal(await server.activeSession(req(a, CHROME_WIN)), null);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM revoked_sessions").get().n, 1);
});

test("Thu hoi: dang xuat moi thiet bi -> moi phien cap TRUOC moc het hieu luc, phien dang nhap SAU van dung", async () => {
  const old1 = adminCookie(CHROME_WIN, { ia: Date.now() - 5000 });
  const old2 = adminCookie(FIREFOX_WIN, { ia: Date.now() - 4000 });
  await store.revokeAllSessions(server.readSession(req(old1, CHROME_WIN)));
  store.__resetSessionStore();
  assert.equal(await server.activeSession(req(old1, CHROME_WIN)), null);
  assert.equal(await server.activeSession(req(old2, FIREFOX_WIN)), null);
  const fresh = adminCookie(CHROME_WIN, { ia: Date.now() + 1 });
  assert.equal((await server.activeSession(req(fresh, CHROME_WIN)))?.role, "admin");
});

test("Thu hoi: dang xuat moi thiet bi cua 1 thanh vien khong dang xuat thanh vien khac / admin", async () => {
  const mk = (uid) => server.sign({ t: "session", role: "user", uid, ...server.sessionClaims(req(null, CHROME_WIN), 3600), ia: Date.now() - 1000 });
  const u1 = mk("u1");
  const u2 = mk("u2");
  const admin = adminCookie(CHROME_WIN, { ia: Date.now() - 1000 });
  await store.revokeAllSessions(server.readSession(req(u1, CHROME_WIN)));
  assert.equal(await server.activeSession(req(u1, CHROME_WIN)), null);
  assert.equal((await server.activeSession(req(u2, CHROME_WIN)))?.uid, "u2");
  assert.equal((await server.activeSession(req(admin, CHROME_WIN)))?.role, "admin");
});

// ---------------------------------------------------------------------------- SSRF
test("SSRF: IPv6 mang IPv4 noi bo (compat / mapped / SIIT / NAT64 / dang viet day du) deu bi chan", () => {
  for (const ip of [
    "::127.0.0.1", "::7f00:1", "::ffff:127.0.0.1", "::ffff:7f00:1", "0:0:0:0:0:ffff:7f00:1", "::ffff:0:10.0.0.1",
    "64:ff9b::a9fe:a9fe", "64:ff9b::192.168.1.1", "64:ff9b:1::808:808", "::", "::1", "fe80::1", "fc00::1", "ff02::1",
    "127.0.0.1", "10.0.0.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "not-an-ip",
  ]) assert.equal(isBlockedIp(ip), true, ip);
});

test("SSRF: dia chi cong khai (IPv4, IPv6, NAT64 cong khai) van duoc phep", () => {
  for (const ip of ["8.8.8.8", "1.1.1.1", "::ffff:8.8.8.8", "64:ff9b::808:808", "2606:4700:4700::1111", "2001:4860:4860::8888"]) {
    assert.equal(isBlockedIp(ip), false, ip);
  }
});

test("SSRF: URL voi IPv6 literal nhung IPv4 noi bo bi checkUrl tu choi", () => {
  for (const u of ["http://[::127.0.0.1]/", "http://[::ffff:a9fe:a9fe]/latest/meta-data", "https://[64:ff9b::a00:1]/", "http://[0:0:0:0:0:ffff:7f00:1]/"]) {
    assert.throws(() => checkUrl(u), /nội bộ|đặc biệt/, u);
  }
  assert.equal(checkUrl("https://example.com/a#x").href, "https://example.com/a");
});

// ---------------------------------------------------------------------------- open redirect
test("Chuyen huong ve ten mien chinh thuc: //evil, /\\evil, ///evil khong bien thanh URL ngoai", () => {
  const official = new URL("https://diejj.vercel.app");
  for (const path of ["//evil.com/x", "/\\evil.com", "///evil.com", "/\\/evil.com/a", "/%2F%2Fevil.com"]) {
    const u = officialRedirectUrl(official, path, "?q=1");
    assert.equal(u.origin, "https://diejj.vercel.app", path);
  }
  assert.equal(officialRedirectUrl(official, "/pricing", "?a=b").href, "https://diejj.vercel.app/pricing?a=b");
  // doi chung: cach ghep chuoi cu bi lua sang ten mien la
  assert.equal(new URL("//evil.com/x", official).host, "evil.com");
});

// ---------------------------------------------------------------------------- dang nhap Telegram: khop ma so
const VICTIM = { id: 111, username: "victim" };
const ATTACKER = { id: 222, username: "attacker" };

async function newLogin() {
  const res = await members.createLoginToken({ ip: "113.161.12.34", ua: CHROME_WIN });
  assert.match(res.match, /^\d{2}$/);
  return res;
}

test("Dang nhap Telegram: bam Start chi hoi xac nhan (chua dang nhap), 3 ma khac nhau co ma dung, kem thiet bi / IP rut gon", async () => {
  const { token, match, challenge } = await newLogin();
  const p = await members.beginLoginConfirm(token, VICTIM);
  assert.equal(p.legacy, false);
  assert.equal(new Set(p.choices).size, 3);
  assert.ok(p.choices.includes(match));
  assert.equal(p.info.device, "Chrome · Windows");
  assert.equal(p.info.ip, "113.161.x.x");
  assert.equal((await members.claimLogin(challenge)).status, "pending", "chua chon ma -> chua dang nhap");
});

test("Dang nhap Telegram: chon dung ma -> trinh duyet tao link dang nhap; link chi dung 1 lan", async () => {
  const { token, match, challenge } = await newLogin();
  const p = await members.beginLoginConfirm(token, VICTIM);
  assert.equal(await members.finishLoginConfirm(p.ref, match, VICTIM), "ok");
  const done = await members.claimLogin(challenge);
  assert.equal(done.status, "done");
  assert.equal(String(done.user.telegram_id), "111");
  await assert.rejects(members.claimLogin(challenge), (e) => e.status === 410);
  assert.equal(await members.finishLoginConfirm(p.ref, match, VICTIM), "expired");
});

test("Dang nhap Telegram: lua gui link -> nan nhan chon sai ma => link bi huy, trinh duyet ke gian nhan 410", async () => {
  const { token, match, challenge } = await newLogin();
  const p = await members.beginLoginConfirm(token, VICTIM);
  const wrong = p.choices.find((c) => c !== match);
  assert.equal(await members.finishLoginConfirm(p.ref, wrong, VICTIM), "mismatch");
  await assert.rejects(members.claimLogin(challenge), (e) => e.status === 410 && /sai mã/.test(e.message));
  assert.equal(await members.finishLoginConfirm(p.ref, match, VICTIM), "expired", "khong cho doan lai");
});

test("Dang nhap Telegram: 'Khong phai toi' huy link; nguoi thu 2 khong chiem duoc link dang cho xac nhan", async () => {
  const a = await newLogin();
  const pa = await members.beginLoginConfirm(a.token, VICTIM);
  assert.equal(await members.beginLoginConfirm(a.token, ATTACKER), null);
  assert.equal(await members.finishLoginConfirm(pa.ref, a.match, ATTACKER), "expired");
  assert.equal(await members.finishLoginConfirm(pa.ref, "x", VICTIM), "denied");
  await assert.rejects(members.claimLogin(a.challenge), (e) => e.status === 410 && /từ chối/.test(e.message));
});

test("Dang nhap Telegram: token / ref / lua chon sai dinh dang bi bo qua", async () => {
  assert.equal(await members.beginLoginConfirm("short", VICTIM), null);
  assert.equal(await members.beginLoginConfirm("A".repeat(32), VICTIM), null);
  assert.equal(await members.finishLoginConfirm("zz", "12", VICTIM), "expired");
  assert.equal(await members.finishLoginConfirm("a".repeat(32), "12", VICTIM), "expired");
  assert.equal(members.maskIp("2001:ee0:4f1:9::1"), "2001:ee0:4f1:…");
  assert.equal(members.maskIp(""), "không rõ");
});

// ---------------------------------------------------------------------------- bao cao CSP
test("Bao cao CSP: ca 2 dinh dang, bo query (token) trong URL, gioi han so dong", () => {
  const legacy = summarizeCspReports({ "csp-report": {
    "document-uri": "https://diejj.vercel.app/pricing?token=SECRET", "violated-directive": "script-src-elem",
    "effective-directive": "script-src-elem", "blocked-uri": "https://evil.example/x.js?k=SECRET2",
  } });
  assert.equal(legacy.length, 1);
  assert.match(legacy[0], /script-src-elem blocked=https:\/\/evil\.example\/x\.js page=https:\/\/diejj\.vercel\.app\/pricing/);
  assert.doesNotMatch(legacy[0], /SECRET/);
  const modern = summarizeCspReports(Array.from({ length: 30 }, () => ({
    type: "csp-violation", body: { effectiveDirective: "require-trusted-types-for", blockedURL: "trusted-types-sink", documentURL: "https://diejj.vercel.app/", disposition: "report" },
  })));
  assert.equal(modern.length, 10);
  assert.match(modern[0], /^report require-trusted-types-for blocked=trusted-types-sink/);
  assert.deepEqual(summarizeCspReports([{ type: "deprecation", body: {} }]), []);
  assert.deepEqual(summarizeCspReports(null), []);
  assert.equal(cleanReportUrl("inline"), "inline");
  assert.equal(cleanReportUrl("data:text/html,<script>"), "data");
});

// ---------------------------------------------------------------- Task 70: fetch ra ngoai co timeout
test("github(): mat mang / timeout -> Response loi (502 / 504), khong nem 500 trong; luon gan signal timeout", async () => {
  const realFetch = globalThis.fetch;
  let seen = null;
  try {
    globalThis.fetch = async (url, init) => { seen = init; throw Object.assign(new Error("timeout"), { name: "TimeoutError" }); };
    const slow = await server.github("/actions/runs/1");
    assert.equal(slow.status, 504);
    assert.match((await slow.json()).message, /không phản hồi/);
    assert.ok(seen.signal instanceof AbortSignal, "fetch GitHub phai co signal (timeout)");

    globalThis.fetch = async () => { throw new TypeError("fetch failed"); };
    const down = await server.github("/actions/workflows/x/dispatches", { method: "POST", body: "{}" });
    assert.equal(down.status, 502);
    assert.equal(down.ok, false);

    // Nguoi goi tu huy -> giu nguyen loi huy
    const ctrl = new AbortController();
    ctrl.abort();
    globalThis.fetch = async (url, init) => { throw init.signal.reason; };
    await assert.rejects(server.github("/x", { signal: ctrl.signal }), { name: "AbortError" });
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("sendTelegram(): fetch co signal timeout (Telegram treo khong giu function toi maxDuration)", async () => {
  const realFetch = globalThis.fetch;
  let seen = null;
  try {
    globalThis.fetch = async (url, init) => { seen = init; return new Response("{}", { status: 200 }); };
    await server.sendTelegram("hi");
    assert.ok(seen.signal instanceof AbortSignal);
  } finally {
    globalThis.fetch = realFetch;
  }
});
