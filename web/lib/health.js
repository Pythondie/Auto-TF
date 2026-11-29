// Kiem tra suc khoe he thong cho admin (Turso, GitHub, Telegram, runtime) - CHI chay phia server.
// Khong bao gio tra ve secret: thong bao loi duoc lam sach (xoa URL / token) truoc khi gui ve trinh duyet.
import "server-only";
import { db, dbConfigured, ensureAuthSchema, ensureSchema, tursoToken, tursoUrl } from "./db";
import { GH_PAT, GH_REPO, etagStats, github, telegramStatus } from "./server";
import { checkTmdb } from "./tmdb";
import { ensureMemberSchema } from "./members";
import { paymentConfig } from "./payments";
import { siteOrigin } from "./site";
import { webhookStatus } from "./telegram";

const TIMEOUT_MS = 6000;

function withTimeout(promise, label) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(Object.assign(new Error(`${label} không phản hồi (${TIMEOUT_MS / 1000}s)`), { code: "TIMEOUT" })), TIMEOUT_MS);
    }),
  ]).finally(() => clearTimeout(timer));
}

/** Xoa moi chuoi bi mat khoi thong bao loi. */
export function scrub(text) {
  let out = String(text || "");
  for (const secret of [tursoUrl(), tursoToken(), GH_PAT, process.env.TELEGRAM_BOT_TOKEN, process.env.TMDB_API_KEY, process.env.TELEGRAM_WEBHOOK_SECRET]) {
    if (secret && secret.length > 6) out = out.split(secret).join("***");
  }
  return out
    .replace(/(libsql|https?|wss?):\/\/[^\s"'`]+/gi, "$1://***")
    .replace(/eyJ[\w-]{8,}\.[\w-]+\.[\w-]+/g, "***")
    .slice(0, 240);
}

/** Goi y sua loi Turso theo ma / thong bao loi. */
function tursoHint(message) {
  const m = message.toLowerCase();
  if (m.includes("401") || m.includes("unauthorized") || m.includes("jwt")) {
    return "Token không hợp lệ cho database này – tạo token mới: turso db tokens create <db>, rồi cập nhật TURSO_AUTH_TOKEN (GitHub Secrets hoặc Vercel).";
  }
  if (m.includes("404") || m.includes("not found")) return "Không tìm thấy database – kiểm tra URL: turso db show <db> --url.";
  if (m.includes("enotfound") || m.includes("getaddrinfo") || m.includes("url_invalid")) return "Sai TURSO_DATABASE_URL (dạng libsql://<db>-<org>.turso.io).";
  if (m.includes("timeout") || m.includes("không phản hồi")) return "Turso phản hồi chậm – thử lại sau.";
  return "";
}

const hostSuffix = (url) => {
  const host = String(url).replace(/^[a-z]+:\/\//i, "").split(/[/?]/)[0];
  return host.includes(".") ? `*.${host.split(".").slice(1).join(".")}` : "";
};

export async function checkTurso() {
  if (!dbConfigured()) return { configured: false, ok: false, error: "Chưa cấu hình TURSO_DATABASE_URL / TURSO_AUTH_TOKEN", hint: "" };
  const started = Date.now();
  try {
    await withTimeout(db().execute("SELECT 1"), "Turso");
    const latencyMs = Date.now() - started;
    await withTimeout(Promise.all([ensureSchema(), ensureAuthSchema()]), "Turso");
    const counts = await withTimeout(db().execute(
      `SELECT (SELECT COUNT(*) FROM media_items) AS media, (SELECT COUNT(*) FROM browser_bookmarks) AS bookmarks,
              (SELECT COUNT(*) FROM tool_history) AS history, (SELECT COUNT(*) FROM admin_otp) AS otp`,
    ), "Turso");
    const row = counts.rows[0] || {};
    return {
      configured: true, ok: true, latencyMs, host: hostSuffix(tursoUrl()),
      counts: { media_items: Number(row.media || 0), browser_bookmarks: Number(row.bookmarks || 0), tool_history: Number(row.history || 0), admin_otp: Number(row.otp || 0) },
    };
  } catch (err) {
    const code = String(err?.code || err?.cause?.code || "UNKNOWN").replace(/[^\w.-]/g, "").slice(0, 40);
    const message = scrub(err?.cause?.message || err?.message || err);
    return { configured: true, ok: false, latencyMs: Date.now() - started, host: hostSuffix(tursoUrl()), code, error: message, hint: tursoHint(`${code} ${message}`) };
  }
}

export async function checkGithub() {
  if (!GH_PAT) return { configured: false, ok: false, error: "Thiếu GH_PAT" };
  try {
    const [rateRes, repoRes] = await withTimeout(Promise.all([
      fetch("https://api.github.com/rate_limit", {
        headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${GH_PAT}`, "User-Agent": "auto-tf-dashboard" },
        cache: "no-store",
      }),
      github(""),
    ]), "GitHub");
    const rate = rateRes.ok ? (await rateRes.json()).resources?.core : null;
    const repo = repoRes.ok ? await repoRes.json() : null;
    const scopes = rateRes.headers.get("x-oauth-scopes");
    return {
      configured: true,
      ok: Boolean(repo),
      repo: GH_REPO,
      private: repo ? Boolean(repo.private) : null,
      canWrite: repo?.permissions ? Boolean(repo.permissions.push || repo.permissions.admin) : null,
      scopes: scopes === null ? null : scopes.split(",").map((s) => s.trim()).filter(Boolean),
      rate: rate ? { limit: rate.limit, remaining: rate.remaining, reset: rate.reset * 1000 } : null,
      etag: { ...etagStats },
      error: repo ? "" : `Không đọc được repo ${GH_REPO} (HTTP ${repoRes.status}) – kiểm tra quyền của GH_PAT`,
    };
  } catch (err) {
    return { configured: true, ok: false, repo: GH_REPO, error: scrub(err?.message || err) };
  }
}

export function runtimeInfo() {
  return {
    env: process.env.VERCEL_ENV || process.env.NODE_ENV || "development",
    region: process.env.VERCEL_REGION || "local",
    deployment: (process.env.VERCEL_DEPLOYMENT_ID || "").replace(/^dpl_/, "").slice(0, 10) || null,
    commit: (process.env.VERCEL_GIT_COMMIT_SHA || "").slice(0, 7) || null,
    buildTime: process.env.BUILD_TIME || null,
    node: process.version,
    uptimeSec: Math.round(process.uptime()),
    rateLimitStore: (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL) ? "upstash" : "memory",
  };
}

/** VIP / thanh toan: tai khoan nhan tien, webhook Telegram, so thanh vien / VIP / yeu cau dang cho. */
export async function checkPayments() {
  const c = paymentConfig();
  const [webhook, stats] = await Promise.all([
    withTimeout(webhookStatus(`${siteOrigin()}/api/telegram/webhook`), "Telegram").catch((err) => ({ configured: true, ok: false, error: scrub(err?.message) })),
    dbConfigured()
      ? withTimeout((async () => {
        await ensureMemberSchema();
        const now = Date.now();
        const r = await db().execute({
          sql: `SELECT (SELECT COUNT(*) FROM users) AS users,
                       (SELECT COUNT(*) FROM users WHERE is_vip = 1 AND vip_expires_at > ?) AS vip,
                       (SELECT COUNT(*) FROM payment_requests WHERE status = 'pending') AS pending,
                       (SELECT COUNT(*) FROM payment_requests WHERE status = 'completed') AS completed`,
          args: [now],
        });
        const row = r.rows[0] || {};
        return { users: Number(row.users || 0), vip: Number(row.vip || 0), pending: Number(row.pending || 0), completed: Number(row.completed || 0) };
      })(), "Turso").catch(() => null)
      : null,
  ]);
  return {
    configured: c.configured,
    ok: c.configured && webhook.ok,
    bank: c.bankName,
    account: c.accountNo ? `…${c.accountNo.slice(-4)}` : "",
    accountName: c.accountName,
    amount: c.amount,
    days: c.days,
    webhook: { ok: Boolean(webhook.ok), pending: webhook.pending ?? null, error: webhook.error ? scrub(webhook.error) : "" },
    stats,
    error: c.configured ? "" : "Chưa đặt BANK_ACCOUNT_NO / BANK_ACCOUNT_NAME (GitHub Secrets) – nút “Tạo mã thanh toán” trả 503.",
  };
}

export async function healthReport() {
  const [turso, gh, telegram, tmdb, payments] = await Promise.all([checkTurso(), checkGithub(), telegramStatus(), checkTmdb(), checkPayments()]);
  return { checkedAt: Date.now(), runtime: runtimeInfo(), turso, github: gh, telegram, tmdb, payments };
}
