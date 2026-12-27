/**
 * Middleware bao mat chay TRUOC moi request (tru file tinh):
 *   1. Rate limiting: API toi da 60 request / phut / IP, trang (HTML + prefetch RSC) bo dem rieng 60 / phut / IP
 *      -> 429 Too Many Requests (trang: man hinh tieng Viet tu tai lai khi het han).
 *      Rieng /api/watch-party (dong bo phong xem chung 5 giay / lan) dung bo dem rieng 60 / phut / IP.
 *      Rieng /api/instabox (chi admin: theo doi tien do tao / dung sandbox) dung bo dem rieng 40 / phut / IP.
 *      Them gioi han THEO IP + ROUTE: doc 30 / phut / route (bo nho), route nang (AI, doc trang, OTP, kiem tra luong,
 *      nhap ma...) 5 / phut / route (Upstash) -> 429 + Retry-After. Than request > 32 KB -> 413 (tru route dong bo).
 *   2. Ep ten mien chinh thuc (chi trong production).
 *   3. Bao ve /api/*: chan User-Agent bot, Origin / Sec-Fetch-Site la, thieu custom header.
 *      + Chu ky HMAC phia client (Web Crypto, nonce + timestamp 5 phut) - che do CHI GHI NHAN (API_SIG_ENFORCE=1 de bat chan).
 *   4. Trang HTML: Content-Security-Policy voi nonce ngau nhien (khong 'unsafe-inline') + bao cao vi pham
 *      (/api/csp-report) + Report-Only: chinh sach DICH (host chinh xac) + Trusted Types (do truoc khi bat that).
 *
 * Toc do: bucket trang + API thuong KHONG cho Redis tren duong gang (dem bo nho ngay, Upstash dem chung chay nen
 * trong waitUntil) - xem docs/adr/0005. HTML trang: "private, no-cache" (khong no-store) -> bfcache.
 *
 * Kho luu tru rate limit:
 *   - Upstash Redis (dung chung moi instance) neu co UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN
 *     (hoac KV_REST_API_URL + KV_REST_API_TOKEN cua tich hop Vercel/Upstash).
 *   - Neu khong co: bo nho tam cua tung instance (van chan duoc spam tu 1 IP, nhung khong dung chung).
 */
import { isProbe } from "./lib/honeypot";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { CLIENT_HEADER, CLIENT_HEADER_VALUE, CSRF_COOKIE, isAllowedOrigin, isTrustedSource, officialRedirectUrl, siteOrigin } from "./lib/site";
import { SIG_ERROR_CODE, SIG_HEADER, SIG_NONCE_HEADER, SIG_TS_HEADER, SIG_WINDOW_MS, signatureBase } from "./lib/api-sig";

export const config = {
  runtime: "nodejs",
  // Bo qua file tinh da hash (_next/static), anh toi uu va file PWA (service worker, manifest, icon):
  // khong can rate limit / CSP, khong ton luot rate limit cua nguoi dung. gh-card: the SVG cho README GitHub profile
  // (GitHub camo tai phia server, CDN cache 4 gio; route tu dat CSP rieng)
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap|sw.js|manifest.webmanifest|store.webmanifest|tarot.webmanifest|icons/|screenshots/|fonts/|space/|icon.svg|apple-icon.png|tai-ve/|gh-card).*)"],
};

// ---------------------------------------------------------------------------
// 1. Rate limiting
// ---------------------------------------------------------------------------
// 1 lan mo trang = 1 trang HTML + ~5-8 request API (phien, loi sam, danh muc...) -> 20/phut qua chat khi
// Upstash dem CHUNG moi instance (bam F5 vai lan da bi chan). Thao tac "dat" (QR, dang nhap) co throttle rieng.
const LIMIT = 60;
const PAGE_LIMIT = 60; // trang HTML + prefetch RSC: bo dem rieng, khong an luot cua API
const PARTY_LIMIT = 60; // host day + nguoi xem hoi 5s / lan (12 / phut moi tab) -> du cho ca nha xem chung 1 IP
const ADMIN_TOOL_LIMIT = 40; // /api/instabox: route tu kiem tra phien admin; bo dem rieng de khong an luot API chung
const REPORT_LIMIT = 30; // /api/csp-report: trinh duyet tu gui bao cao vi pham CSP -> bo dem rieng (bo nho), khong an luot API chung
const READ_ROUTE_LIMIT = 30; // moi route doc / ghi thuong: 30 / phut / IP (bo nho, 0 lenh Redis)
const HEAVY_ROUTE_LIMIT = 5; // route nang: 5 / phut / IP / route (Upstash - luu luong thap nen ton it lenh)
const MAX_BODY_BYTES = 32 * 1024;
const WINDOW_MS = 60_000;
const MAX_TRACKED_IPS = 10_000;

type LimitResult = { success: boolean; limit: number; remaining: number; reset: number };

// Cat khoang trang / dau nhay / tien to "Bearer" lo dan thua khi tao secret (loi pho bien -> Upstash 401 -> roi ve bo nho)
const cleanEnv = (v?: string) => String(v || "").replace(/[\s"']/g, "").replace(/^Bearer/i, "") || undefined;
const redisUrl = cleanEnv(process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL);
const redisToken = cleanEnv(process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN);

const redis = redisUrl && redisToken ? new Redis({ url: redisUrl, token: redisToken }) : null;
const makeLimiter = (limit: number, prefix: string) =>
  redis
    ? new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(limit, "1 m"),
        prefix,
        ephemeralCache: new Map(), // IP da bi chan -> tu choi ngay, khong ton request Redis
        // Ham chay o vung sin1 (Singapore, cung vung Redis) -> thuong < 50ms; 2s du cho lan bat tay TLS dau tien
        timeout: 2000,
        analytics: false,
      })
    : null;
const upstash = makeLimiter(LIMIT, "atf:ratelimit");
const upstashParty = makeLimiter(PARTY_LIMIT, "atf:ratelimit:party");
const upstashAdminTool = makeLimiter(ADMIN_TOOL_LIMIT, "atf:ratelimit:admintool");
const upstashPage = makeLimiter(PAGE_LIMIT, "atf:ratelimit:page");
const upstashHeavy = makeLimiter(HEAVY_ROUTE_LIMIT, "atf:ratelimit:heavy");
type Bucket = "main" | "page" | "party" | "admintool" | "report" | "heavy";

// Fallback: sliding window log trong bo nho (LRU, gioi han so IP de khong tran RAM)
const memoryHits = new Map<string, number[]>();

function memoryLimit(key: string, max = LIMIT): LimitResult {
  const now = Date.now();
  const recent = (memoryHits.get(key) || []).filter((t) => now - t < WINDOW_MS);
  const success = recent.length < max;
  if (success) recent.push(now);
  memoryHits.delete(key);
  memoryHits.set(key, recent);
  if (memoryHits.size > MAX_TRACKED_IPS) {
    const oldest = memoryHits.keys().next().value;
    if (oldest !== undefined) memoryHits.delete(oldest);
  }
  return { success, limit: max, remaining: Math.max(0, max - recent.length), reset: (recent[0] ?? now) + WINDOW_MS };
}

// ---------------------------------------------------------------------------
// 0. Bay may quet lo hong (honeypot) - 0 dong, chi bo nho instance
// ---------------------------------------------------------------------------
// Bot do tim file nhay cam / CMS khac (/.env, /.git/config, /wp-admin, *.php, phpMyAdmin, Spring actuator, duong dan
// leo thu muc...). Web nay KHONG co duong dan nao nhu vay -> tra 404 ngay tai edge (khong ton function / render trang).
// Cham bay >= PROBE_STRIKES lan / 10 phut -> IP vao "danh sach den mem" SUSPECT_MS: gioi han chat (SUSPECT_LIMIT / phut cho
// moi request) va chan han route nang (AI, dang nhap, OTP...). Khong chan vinh vien: IP nha mang VN dung chung (CGNAT).
const PROBE_STRIKES = 3;
const PROBE_WINDOW_MS = 10 * 60_000;
const SUSPECT_MS = 30 * 60_000;
const SUSPECT_LIMIT = 20;
const strikes = new Map<string, number[]>();
const suspects = new Map<string, number>();
let probeCount = 0;


function noteProbe(ip: string): void {
  const now = Date.now();
  const recent = (strikes.get(ip) || []).filter((t) => now - t < PROBE_WINDOW_MS);
  recent.push(now);
  strikes.delete(ip);
  strikes.set(ip, recent);
  if (recent.length >= PROBE_STRIKES) suspects.set(ip, now + SUSPECT_MS);
  for (const m of [strikes, suspects] as Map<string, unknown>[]) {
    while (m.size > MAX_TRACKED_IPS) {
      const oldest = m.keys().next().value;
      if (oldest === undefined) break;
      m.delete(oldest);
    }
  }
  probeCount += 1;
  if (probeCount % 50 === 1) console.warn(`[honeypot] ${probeCount} request do lo hong tu khi instance khoi dong, ${suspects.size} IP dang bi gioi han`);
}

function isSuspect(ip: string): boolean {
  const until = suspects.get(ip);
  if (!until) return false;
  if (Date.now() < until) return true;
  suspects.delete(ip);
  return false;
}

// Circuit breaker: Upstash loi / cham -> tam ngung goi Upstash 30s, dung bo nho tam.
// (Khi timeout, @upstash/ratelimit tra ve success=true = CHO QUA tat ca -> khong duoc tin ket qua do.)
const UPSTASH_COOLDOWN_MS = 30_000;
let upstashDownUntil = 0;

// Gioi han + khoa bo nho tam cua tung bucket (dung khi Upstash tat / loi / bucket "khong chan")
const BUCKET_MAX: Record<Bucket, number> = { main: LIMIT, page: PAGE_LIMIT, party: PARTY_LIMIT, admintool: ADMIN_TOOL_LIMIT, report: REPORT_LIMIT, heavy: HEAVY_ROUTE_LIMIT };
const memoryKey = (bucket: Bucket, ip: string) => (bucket === "main" ? ip : `${bucket}:${ip}`);

// Rate limit "chi cho Redis khi can" (trang HTML + API thuong - 99% luu luong):
//   - Instance da co so lieu Upstash MOI (<= 15 giay) cho IP nay va IP con DU luot (> SKIP_MARGIN): quyet dinh NGAY
//     (0 ms), tu tru 1 luot, lenh Redis (dem chung) chay NEN trong waitUntil va cap nhat lai so lieu.
//   - Chua co so lieu (instance moi / IP moi), so lieu cu, hoac sap het luot: CHO Redis nhu truoc -> ke tan cong rai
//     request ra nhieu instance van bi dem chinh xac; nguoi dung thuong chi cho Redis o request dau moi 15 giay.
//   - Het luot -> 429 ngay toi khi het cua so. Route nang (AI, OTP, dang nhap...) + admin + xem chung luon cho Redis.
const NON_BLOCKING_BUCKETS = new Set<Bucket>(["page", "main"]);
const SKIP_MARGIN = 10;
const QUOTA_FRESH_MS = 15_000;
const sharedQuota = new Map<string, { remaining: number; until: number }>(); // "bucket:ip" -> so lieu Upstash gan nhat

function noteSharedQuota(key: string, success: boolean, remaining: number, reset: number): void {
  sharedQuota.delete(key);
  // Bi chan: giu toi het cua so. Con luot: chi tin trong QUOTA_FRESH_MS (instance khac cung dang tieu luot)
  sharedQuota.set(key, success ? { remaining, until: Math.min(reset, Date.now() + QUOTA_FRESH_MS) } : { remaining: 0, until: reset });
  while (sharedQuota.size > MAX_TRACKED_IPS) {
    const oldest = sharedQuota.keys().next().value;
    if (oldest === undefined) break;
    sharedQuota.delete(oldest);
  }
}

async function rateLimit(ip: string, event: NextFetchEvent, bucket: Bucket = "main"): Promise<LimitResult> {
  if (bucket === "report") return memoryLimit(`report:${ip}`, REPORT_LIMIT); // khong ton lenh Redis cho bao cao
  const limiter = bucket === "party" ? upstashParty : bucket === "admintool" ? upstashAdminTool : bucket === "page" ? upstashPage : bucket === "heavy" ? upstashHeavy : upstash;
  const max = BUCKET_MAX[bucket];
  const key = `${bucket}:${ip}`;
  const deferrable = Boolean(limiter) && NON_BLOCKING_BUCKETS.has(bucket);
  if (limiter && deferrable && Date.now() >= upstashDownUntil) {
    const shared = sharedQuota.get(key);
    if (shared && shared.until <= Date.now()) sharedQuota.delete(key);
    else if (shared && shared.remaining <= 0) return { success: false, limit: max, remaining: 0, reset: shared.until };
    else if (shared && shared.remaining > SKIP_MARGIN) {
      const local = memoryLimit(memoryKey(bucket, ip), max);
      if (!local.success) return local;
      shared.remaining -= 1; // tru truoc: request nay chua kip duoc Redis dem
      event.waitUntil(
        limiter.limit(ip).then(async (r) => {
          if (r.reason === "timeout") return;
          noteSharedQuota(key, r.success, r.remaining, r.reset);
          await r.pending;
        }).catch((err) => console.error("[ratelimit] Upstash loi (nen):", err)),
      );
      return { ...local, remaining: Math.min(local.remaining, shared.remaining) };
    }
  }
  if (limiter && Date.now() >= upstashDownUntil) {
    try {
      const r = await limiter.limit(ip);
      event.waitUntil(r.pending);
      if (r.reason !== "timeout") {
        if (deferrable) noteSharedQuota(key, r.success, r.remaining, r.reset);
        return { success: r.success, limit: r.limit, remaining: r.remaining, reset: r.reset };
      }
      console.warn("[ratelimit] Upstash timeout -> dung bo nho tam");
    } catch (err) {
      console.error("[ratelimit] Upstash loi -> dung bo nho tam:", err);
    }
    upstashDownUntil = Date.now() + UPSTASH_COOLDOWN_MS;
  }
  return memoryLimit(memoryKey(bucket, ip), max);
}

// Route nang (ton AI / goi mang ngoai / chong do ma): moi phuong thuc deu tinh vao bucket 5 / phut.
const HEAVY_ROUTES = [
  "/api/tarot", // POST = goi AI (GET = xem luot con lai -> bucket doc)
  "/api/browse",
  "/api/auth/request",
  "/api/auth/verify",
  "/api/auth/telegram/start",
  "/api/phone/access",
  "/api/tv/health",
  "/api/push",
  "/api/subscribe", // dang ky ban tin (gui thu xac nhan) + link xac nhan / huy (chong do token)
  "/api/waitlist", // waitlist do nhu cau (ghi email) - chong spam
  "/api/admin/affiliate/autofill",
  "/api/admin/sandbox/launch",
  "/api/workflows/batch",
  "/api/video-transcript", // POST = goi Monid (GET = xem bat / tat -> bucket doc)
  "/api/social", // POST = tra cuu TikTok / Instagram qua Monid (GET = bat / tat + hoi ket qua -> bucket doc)
];
// Hoi lien tuc hop le (dang nhap Telegram hoi 2-3 giay / lan; dong bo Cloud) -> khong ap gioi han doc theo route
const ROUTE_LIMIT_EXEMPT = new Set(["/api/auth/telegram/poll", "/api/sync"]);
// Route nhan du lieu lon hop le (dong bo du lieu ca nhan) -> route tu gioi han; con lai > 32 KB = 413
// /api/tarot: Chat AI co the kem anh / PDF (route tu chan theo tung loai - kind chat ~3,5 MB, loai khac 4-32 KB)
const BIG_BODY_ROUTES = new Set(["/api/sync", "/api/me/vault", "/api/telegram/webhook", "/api/webhooks/instabox", "/api/csp-report", "/api/tarot"]);

/** Khoa route on dinh: bo phan dong (id) -> /api/workflows/123/run = /api/workflows/:id/run. */
function routeKey(pathname: string): string {
  return pathname.split("/").slice(0, 5).map((seg) => (/^\d+$|^[\w-]{16,}$/.test(seg) ? ":id" : seg)).join("/");
}

function isHeavy(pathname: string, method: string): boolean {
  if (pathname === "/api/tarot" || pathname === "/api/video-transcript" || pathname === "/api/social") return method !== "GET" && method !== "HEAD";
  return HEAVY_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`));
}

async function routeLimit(ip: string, pathname: string, method: string, event: NextFetchEvent): Promise<LimitResult | null> {
  if (ROUTE_LIMIT_EXEMPT.has(pathname)) return null;
  const key = `${ip}|${routeKey(pathname)}`;
  if (isHeavy(pathname, method)) return rateLimit(key, event, "heavy");
  return memoryLimit(`route:${key}`, READ_ROUTE_LIMIT);
}

// ---------------------------------------------------------------------------
// Chu ky HMAC phia client (chong script goi API truc tiep / phat lai request)
// ---------------------------------------------------------------------------
// Khoa = token CSRF (cookie httpOnly atf_csrf + ban sao trong bo nho trang). Client ky "METHOD\nPATH\nTS\nNONCE"
// bang Web Crypto; server kiem: dung chu ky, |now - ts| <= 5 phut, nonce chua dung (bo nho instance).
// Mac dinh CHI GHI NHAN (log dem, khong PII); API_SIG_ENFORCE=1 -> chan 403.
const seenNonces = new Map<string, number>();
const sigKeys = new Map<string, CryptoKey>();
const sigStats = { ok: 0, missing: 0, bad: 0, stale: 0, replay: 0 };
let sigLoggedAt = 0;

async function hmacKey(secret: string): Promise<CryptoKey> {
  let key = sigKeys.get(secret);
  if (!key) {
    key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    if (sigKeys.size > 2000) sigKeys.clear();
    sigKeys.set(secret, key);
  }
  return key;
}

function b64urlToBytes(s: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[\w-]{20,100}$/.test(s)) return null;
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

type SigResult = "ok" | "missing" | "bad" | "stale" | "replay";

async function checkSignature(request: NextRequest): Promise<SigResult> {
  const secret = request.cookies.get(CSRF_COOKIE)?.value;
  const sig = request.headers.get(SIG_HEADER);
  const ts = Number(request.headers.get(SIG_TS_HEADER));
  const nonce = request.headers.get(SIG_NONCE_HEADER) || "";
  if (!secret || !sig || !ts || !nonce) return "missing";
  const now = Date.now();
  if (!Number.isFinite(ts) || Math.abs(now - ts) > SIG_WINDOW_MS) return "stale";
  if (!/^[\w-]{8,64}$/.test(nonce)) return "bad";
  const bytes = b64urlToBytes(sig);
  if (!bytes) return "bad";
  const { pathname, search } = request.nextUrl;
  const valid = await crypto.subtle.verify("HMAC", await hmacKey(secret), bytes, new TextEncoder().encode(signatureBase(request.method, `${pathname}${search}`, ts, nonce)));
  if (!valid) return "bad";
  if (seenNonces.has(nonce)) return "replay";
  seenNonces.set(nonce, now);
  if (seenNonces.size > 20_000) {
    for (const [n, at] of seenNonces) { if (now - at > SIG_WINDOW_MS) seenNonces.delete(n); }
  }
  return "ok";
}

function noteSignature(result: SigResult) {
  sigStats[result] += 1;
  const now = Date.now();
  if (result !== "ok" && now - sigLoggedAt > 60_000) {
    sigLoggedAt = now;
    console.warn(`[api-sig] ${JSON.stringify(sigStats)}`); // chi so dem - khong IP / URL / noi dung
  }
}

/** Man hinh 429 cho trang: tieng Viet, tu tai lai khi het han (meta refresh - khong can script). */
function tooManyPage(seconds: number): string {
  const s = Math.min(60, Math.max(1, Math.round(seconds) || 1));
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="${s}"><title>Chậm lại một chút</title>
<style>html,body{height:100%;margin:0}body{display:grid;place-items:center;background:#000;color:#e5e5e5;font:15px/1.6 system-ui,sans-serif;text-align:center;padding:24px}
main{max-width:420px}h1{font-size:20px;margin:0 0 8px}p{margin:0;color:#a3a3a3}b{color:#fff}</style></head>
<body><main><h1>Bạn tải trang hơi nhanh</h1><p>Đã vượt giới hạn ${PAGE_LIMIT} lần / phút để chống spam. Trang sẽ tự tải lại sau <b>${s} giây</b>.</p></main></body></html>`;
}

function clientIp(request: NextRequest): string {
  // Tren Vercel, x-real-ip / x-forwarded-for do edge network cua Vercel dat (client khong gia mao duoc)
  return (
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

function rateLimitHeaders(r: LimitResult): Record<string, string> {
  return {
    "X-RateLimit-Limit": String(r.limit),
    "X-RateLimit-Remaining": String(r.remaining),
    "X-RateLimit-Reset": String(Math.ceil(r.reset / 1000)),
  };
}

// ---------------------------------------------------------------------------
// 3. Bao ve API
// ---------------------------------------------------------------------------
// Cong cu script / scanner pho bien. Trinh duyet that khong bao gio gui cac UA nay.
const BOT_UA =
  /(curl|wget|python-requests|python-urllib|aiohttp|httpx|go-http-client|java\/|okhttp|libwww-perl|lwp::|scrapy|httpclient|node-fetch|undici|axios|postman|insomnia|nikto|sqlmap|nmap|masscan|zgrab|nuclei|dirbuster|gobuster|ffuf|wpscan|acunetix|nessus|openvas|burp|semrush|ahrefs|mj12bot|dotbot|petalbot|bytespider|gptbot|ccbot|claudebot|googlebot|bingbot|yandexbot|baiduspider|duckduckbot|applebot|facebookexternalhit|spider|crawler)/i;

const TELEGRAM_WEBHOOK = "/api/telegram/webhook";
// Webhook InstaBox (Standard Webhooks): request tu server InstaBox -> route tu xac thuc chu ky HMAC (INSTABOX_WEBHOOK_SECRET)
const INSTABOX_WEBHOOK = "/api/webhooks/instabox";
// Endpoint may-goi-may (GitHub Actions theo lich): route tu xac thuc "Authorization: Bearer <CRON_SECRET>"
const CRON_PREFIX = "/api/cron/";
// Bao cao vi pham CSP: trinh duyet tu gui (khong co header tuy bien / CSRF) -> route chi ghi log, gioi han kich thuoc
const CSP_REPORT = "/api/csp-report";
// Link xac nhan / huy ban tin (GET ?token=): nguoi dung bam tu Telegram / ung dung email -> dieu huong cheo trang,
// khong co header tuy bien -> bo qua kiem tra trinh duyet; route tu kiem token 32 byte (sai -> 404, khong ghi gi).
const SUBSCRIBE_LINKS = new Set(["/api/subscribe/confirm", "/api/subscribe/huy"]);
// Webhook thanh toan (khung, TAT mac dinh qua PAYMENT_WEBHOOK_ENABLED): may-goi-may -> route tu xac thuc token / HMAC,
// chua bat -> 404. Van chiu rate limit theo IP + route.
const PAYMENT_WEBHOOK = "/api/payment/webhook";
const WATCH_PARTY = "/api/watch-party";
const INSTABOX = "/api/instabox";
const SANDBOX = "/api/admin/sandbox/"; // Trinh gia lap (chi admin) - chung bucket admintool voi /api/instabox
const PHONE_CLOUD = "/api/phone/cloud"; // Dien thoai ao -> Cloud Android (chi admin / nguoi co ma rieng) - cung bucket admintool
const PHONE_ACCESS = "/api/phone/access"; // Nhap ma rieng mo Cloud Android - bucket admintool (chong do ma)
const PHONE_COOKIE = "atf_phone";
const AFFILIATE_ADMIN = "/api/admin/affiliate"; // Quan ly Goc Deal + /autofill (chi admin) - cung bucket admintool
const SYNC = "/api/sync";
// Trang chay EmulatorJS trong iframe sandbox (origin rieng) - route tu dat CSP rieng cua no
const ARCADE_FRAME = "/arcade/play";
const SESSION_COOKIE = "atf_session";

function denyApi(status: number, error: string, extra: Record<string, string> = {}, code?: string) {
  return NextResponse.json(
    code ? { error, code } : { error },
    { status, headers: { "Cache-Control": "no-store", ...extra } },
  );
}

function checkApiRequest(request: NextRequest): NextResponse | null {
  const ua = request.headers.get("user-agent") || "";
  if (ua.length < 10 || BOT_UA.test(ua)) return denyApi(403, "Client không được phép");

  // Trinh duyet hien dai luon gui Sec-Fetch-Site: chi chap nhan request cung origin
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin") return denyApi(403, "Request chéo trang bị chặn");

  // Origin (neu co) phai la ten mien chinh thuc. Request thay doi du lieu phai chung minh
  // nguon goc: Origin hop le, hoac (khi trinh duyet khong gui Origin) Sec-Fetch-Site: same-origin.
  const origin = request.headers.get("origin");
  const safeMethod = request.method === "GET" || request.method === "HEAD";
  if (origin && !isAllowedOrigin(origin)) return denyApi(403, "Origin không hợp lệ");
  if (!safeMethod && !isTrustedSource(request.headers)) return denyApi(403, "Origin không hợp lệ");

  // Custom header: form HTML / the <img> / bot don gian khong gui duoc; cross-origin can preflight
  if (request.headers.get(CLIENT_HEADER) !== CLIENT_HEADER_VALUE) {
    return denyApi(403, "Thiếu header bảo mật");
  }
  return null;
}

// ---------------------------------------------------------------------------
// 4. Content-Security-Policy (nonce)
// ---------------------------------------------------------------------------
function buildCsp(nonce: string, plainLocal = false): string {
  const dev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    // 'strict-dynamic': chi script co nonce (va script do chung nap) duoc chay -> chan XSS inline
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'nonce-${nonce}'`,
    // Anh / video / iframe ben ngoai cho cac ung dung tren Dock (Rap phim, Dien thoai ao).
    // Chi noi long nguon TAI NGUYEN; script van chi chay khi co nonce (khong the chen script tu cac nguon nay).
    "img-src 'self' data: blob: https:",
    "font-src 'self'",
    // https: cho hls.js tai playlist / segment .m3u8 tu CDN bat ky
    "connect-src 'self' https:",
    "media-src 'self' blob: https:",
    // 'self': iframe sandbox cua Tram Game (/arcade/play)
    // https://dashboard.instabox.sh: trinh xem desktop cua Trinh gia lap (chi admin) - khai bao DICH DANH, khong wildcard.
    // https: (co tu truoc) cho Rap phim nhung trang / trinh phat https bat ky.
    "frame-src 'self' https://dashboard.instabox.sh https:",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    // http://localhost (do Lighthouse A/B tren runner CI): khong nang cap -> tai nguyen cung goc khong bi chuyen sang https
    ...(dev || plainLocal ? [] : ["upgrade-insecure-requests"]),
    // Bao cao vi pham ve /api/csp-report: phat hien som XSS / script la bi chan (report-uri cho trinh duyet cu)
    `report-uri ${CSP_REPORT}`,
    "report-to csp-endpoint",
  ].join("; ");
}

// Chinh sach DICH (Report-Only): host CHINH XAC thay cho wildcard https:. Trinh duyet chi BAO CAO vi pham ve /api/csp-report
// (khong chan) -> do du lieu that truoc khi siet chinh sach dang thi hanh. Luu y: luong IPTV / file video cua nguoi dung
// den tu hang nghin CDN khong liet ke duoc -> media-src / connect-src cua chinh sach dich se bao cao cac host do (du kien).
const FRAME_HOSTS = [
  "https://www.youtube-nocookie.com", // trinh nhung YouTube chinh thuc (Rap phim, trinh phat da nang)
  "https://www.tiktok.com", // trinh nhung TikTok chinh thuc
  "https://drive.google.com", // xem truoc Google Drive (trinh phat da nang)
  "https://dashboard.instabox.sh", // Cloud Android / trinh gia lap (chi admin / ma rieng)
];
const CONNECT_HOSTS = [
  "https://iptv-org.github.io", "https://cdn.jsdelivr.net", "https://raw.githubusercontent.com", // playlist kenh TV
  "https://archive.org", "https://*.archive.org", // Kho phim mo (Internet Archive)
  "https://test-streams.mux.dev", "https://bitdash-a.akamaihd.net", "https://demo.unified-streaming.com", "https://commondatastorage.googleapis.com", // phim mo chon loc
];
const MEDIA_HOSTS = ["https://archive.org", "https://*.archive.org", "https://test-streams.mux.dev", "https://bitdash-a.akamaihd.net", "https://demo.unified-streaming.com", "https://commondatastorage.googleapis.com"];

function buildTargetCsp(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    `style-src 'self' 'nonce-${nonce}'`,
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self' ${CONNECT_HOSTS.join(" ")}`,
    `media-src 'self' blob: ${MEDIA_HOSTS.join(" ")}`,
    `frame-src 'self' ${FRAME_HOSTS.join(" ")}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    // KHONG co upgrade-insecure-requests: trinh duyet bo qua chi thi nay trong Report-Only va in canh bao console
    // (smoke test deploy coi la vi pham CSP). Chinh sach dang thi hanh van giu upgrade-insecure-requests.
    `report-uri ${CSP_REPORT}`,
    "report-to csp-endpoint",
  ].join("; ");
}

// Trusted Types o che do CHI BAO CAO: ghi nhan moi cho gan chuoi vao "sink" DOM nguy hiem (innerHTML, script.src...)
// ma khong chan gi -> du lieu de bat require-trusted-types-for that su sau nay ma khong lam vo trang.
const TRUSTED_TYPES_REPORT_ONLY = `require-trusted-types-for 'script'; report-uri ${CSP_REPORT}; report-to csp-endpoint`;

// ---------------------------------------------------------------------------
export async function middleware(request: NextRequest, event: NextFetchEvent) {
  const { pathname, search } = request.nextUrl;
  const isApi = pathname === "/api" || pathname.startsWith("/api/");
  const ip = clientIp(request);

  // 0. Bay may quet: 404 ngay (than rong, khong cache) + ghi diem IP
  if (isProbe(pathname, request.url)) {
    noteProbe(ip);
    return new NextResponse("Not Found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  }
  // IP vua do lo hong: gioi han chat moi request + chan route nang (AI / dang nhap / OTP) trong SUSPECT_MS
  if (isSuspect(ip)) {
    const s = memoryLimit(`suspect:${ip}`, SUSPECT_LIMIT);
    if (!s.success || isHeavy(pathname, request.method)) {
      const retryAfter = String(Math.max(60, Math.ceil(((suspects.get(ip) || Date.now()) - Date.now()) / 1000)));
      return isApi
        ? denyApi(429, "Too Many Requests – thử lại sau ít phút.", { "Retry-After": retryAfter, "Cache-Control": "no-store" })
        : new NextResponse("Too Many Requests", { status: 429, headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": retryAfter, "Cache-Control": "no-store" } });
    }
  }

  // 1. Rate limit theo IP
  const bucket: Bucket = !isApi ? "page"
    : pathname === CSP_REPORT ? "report"
    : pathname === WATCH_PARTY ? "party"
    : pathname === INSTABOX || pathname.startsWith(SANDBOX) || pathname === PHONE_CLOUD || pathname === PHONE_ACCESS || pathname === AFFILIATE_ADMIN || pathname.startsWith(`${AFFILIATE_ADMIN}/`) ? "admintool"
    : "main";
  const limit = await rateLimit(clientIp(request), event, bucket);
  const rlHeaders = rateLimitHeaders(limit);
  if (!limit.success) {
    const retryAfter = String(Math.max(1, Math.ceil((limit.reset - Date.now()) / 1000)));
    const headers = { ...rlHeaders, "Retry-After": retryAfter, "Cache-Control": "no-store" };
    if (isApi) return denyApi(429, "Too Many Requests – thử lại sau ít phút.", headers);
    return new NextResponse(tooManyPage(Number(retryAfter)), {
      status: 429,
      headers: {
        ...headers,
        "Content-Type": "text/html; charset=utf-8",
        // Trang tinh khong co du lieu nguoi dung: chi cho CSS noi tuyen, khong script
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      },
    });
  }

  // 2. Chi phuc vu trang tren ten mien chinh thuc (production)
  if (!isApi && process.env.VERCEL_ENV === "production") {
    const official = new URL(siteOrigin());
    if (request.nextUrl.host !== official.host) {
      return NextResponse.redirect(officialRedirectUrl(official, pathname, search), 308);
    }
  }

  // 3. API: chan bot / request chéo trang
  if (isApi) {
    // 1b. Gioi han theo IP + route (sau bucket chung) - bo qua may-goi-may (webhook / cron / bao cao CSP: co bucket rieng)
    if (bucket === "main" && !pathname.startsWith(CRON_PREFIX) && pathname !== TELEGRAM_WEBHOOK && pathname !== INSTABOX_WEBHOOK) {
      const per = await routeLimit(clientIp(request), pathname, request.method, event);
      if (per && !per.success) {
        const retryAfter = String(Math.max(1, Math.ceil((per.reset - Date.now()) / 1000)));
        return denyApi(429, "Too Many Requests – thử lại sau ít phút.", { ...rateLimitHeaders(per), "Retry-After": retryAfter, "Cache-Control": "no-store" });
      }
    }
    // Than request qua lon -> 413 truoc khi ton function (route van tu doc gioi han thuc te - chunked)
    if (!BIG_BODY_ROUTES.has(pathname) && Number(request.headers.get("content-length") || 0) > MAX_BODY_BYTES) {
      return NextResponse.json({ error: "Dữ liệu gửi lên quá lớn.", code: "payload_too_large" }, { status: 413, headers: { "Cache-Control": "no-store" } });
    }
    // Quyen admin (GitHub Actions, ghi Turso) kiem tra trong tung route (requireAdmin) - tang server.
    // Webhook Telegram: request tu server Telegram (khong UA trinh duyet / Origin / custom header) ->
    // bo qua kiem tra trinh duyet; route tu xac thuc header X-Telegram-Bot-Api-Secret-Token.
    // Cron (/api/cron/*): goi tu GitHub Actions bang curl -> cung bo qua kiem tra trinh duyet; thieu / sai
    // token Bearer -> route tra 401 (so sanh hang thoi gian). Van chiu rate limit theo IP o buoc 1.
    // Webhook InstaBox: tuong tu - route kiem chu ky webhook-signature (sai / thieu / qua 5 phut -> 401).
    const machine =
      pathname === TELEGRAM_WEBHOOK ||
      pathname === INSTABOX_WEBHOOK ||
      pathname === CSP_REPORT ||
      pathname === PAYMENT_WEBHOOK ||
      pathname.startsWith(CRON_PREFIX) ||
      (SUBSCRIBE_LINKS.has(pathname) && (request.method === "GET" || request.method === "HEAD"));
    let denied = machine ? null : checkApiRequest(request);
    // Chu ky client: chi kiem request thay doi du lieu tu trinh duyet (GET khong ky de cache / ETag hoat dong binh thuong)
    if (!denied && !machine && request.method !== "GET" && request.method !== "HEAD" && request.cookies.get(CSRF_COOKIE)?.value) {
      const sig = await checkSignature(request);
      noteSignature(sig);
      if (sig !== "ok" && process.env.API_SIG_ENFORCE === "1") denied = denyApi(403, "Phiên làm việc đã cũ – hãy tải lại trang.", {}, SIG_ERROR_CODE);
    }
    // Du lieu Cloud ca nhan (/api/sync, tru danh muc cong khai ?scope=public): chi thanh vien da duyet / admin.
    // Chan som request KHONG co cookie phien (khach) -> 403, khong ton function / Turso.
    // Quyen that (da duoc admin duyet / admin) duoc route kiem tra lai tu Turso.
    if (!denied && pathname === SYNC && request.nextUrl.searchParams.get("scope") !== "public" && !request.cookies.get(SESSION_COOKIE)?.value) {
      denied = denyApi(403, "Lưu dữ liệu lên Cloud cần tài khoản được admin duyệt – đăng ký tại /tai-khoan.");
    }
    // Cloud Android: khong cookie phien lan cookie ma rieng -> 403 ngay tai edge, khong ton function / goi InstaBox.
    // Quyen that (admin / ma rieng con hieu luc) duoc route kiem tra lai (cookie ky HMAC).
    if (!denied && pathname === PHONE_CLOUD && !request.cookies.get(SESSION_COOKIE)?.value && !request.cookies.get(PHONE_COOKIE)?.value) {
      denied = NextResponse.json(
        { error: "Cloud Android chỉ dành cho admin hoặc người có mã truy cập riêng.", code: "phone_locked" },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (denied) {
      for (const [k, v] of Object.entries(rlHeaders)) denied.headers.set(k, v);
      return denied;
    }
    const res = NextResponse.next();
    for (const [k, v] of Object.entries(rlHeaders)) res.headers.set(k, v);
    return res;
  }

  // Iframe tro choi: route /arcade/play tu dat CSP (sandbox, chi cho CDN EmulatorJS) -> khong ghi de
  if (pathname === ARCADE_FRAME) {
    const res = NextResponse.next();
    for (const [k, v] of Object.entries(rlHeaders)) res.headers.set(k, v);
    return res;
  }

  // 4. Trang HTML: CSP nonce. Next.js doc nonce tu request header va gan vao script cua no.
  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64");
  const csp = buildCsp(nonce, request.nextUrl.protocol === "http:" && /^(localhost|127\.0\.0\.1)$/.test(request.nextUrl.hostname));
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set("Content-Security-Policy", csp);
  const plainLocal = request.nextUrl.protocol === "http:" && /^(localhost|127\.0\.0\.1)$/.test(request.nextUrl.hostname);
  // Nhieu chinh sach Report-Only trong 1 header: phan tach bang dau phay (CSP3 §3.1)
  res.headers.set("Content-Security-Policy-Report-Only", `${buildTargetCsp(nonce)}, ${TRUSTED_TYPES_REPORT_ONLY}`);
  res.headers.set("Reporting-Endpoints", `csp-endpoint="${request.nextUrl.origin}${CSP_REPORT}"`);
  // Back / Forward tuc thi (bfcache): Next mac dinh gan "no-store" cho trang dong -> Safari / Firefox (va Chrome
  // nhieu truong hop) KHONG luu trang vao bfcache, bam Quay lai = tai + render lai tu dau. HTML o day khong chua
  // du lieu rieng (chi theme; du lieu tai khoan di qua API no-store) -> "private, no-cache": CDN khong luu, trinh
  // duyet luon hoi lai server khi mo moi, nhung Quay lai / Tien toi duoc khoi phuc ngay tu bo nho.
  // Dang xuat -> PwaBoot tai lai trang duoc khoi phuc tu bfcache (moc "auth epoch"). Chi ap cho request HTML
  // (Accept: text/html); request RSC / prefetch giu mac dinh cua Next.
  if ((request.headers.get("accept") || "").includes("text/html")) res.headers.set("Cache-Control", "private, no-cache, max-age=0, must-revalidate");
  for (const [k, v] of Object.entries(rlHeaders)) res.headers.set(k, v);
  return res;
}
