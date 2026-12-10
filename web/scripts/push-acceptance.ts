// Nghiem thu Phase 4.4 (spec v5) - kenh push ban tin sang, chay END-TO-END tren `next start` that:
//   - DB: Turso that hoac ban gia lap Hrana (TURSO_DATABASE_URL / TURSO_AUTH_TOKEN) - script doc / sua DB truc tiep de kiem.
//   - Telegram Bot API + Resend: server gia lap trong script (TELEGRAM_API_URL / RESEND_API_URL) -> KHONG nhan tin that.
//   - Script tu khoi dong `next start` (can `npm run build` truoc) voi ENV tro toi cac gia lap, roi kiem:
//       1. Token cron sai -> 401, khong gui gi.                         5. Token sai (xac nhan / huy) -> 404, khong gui gi.
//       2. /start nhantin -> 'pending' + nut xac nhan; cron chua gui.     6. Cron lan 1 -> gui moi nguoi active 1 tin (5-8 dong, co link huy).
//       3. Nut xac nhan (nguoi khac bam -> tu choi; chu chat -> 'active'). 7. Cron lan 2 cung ngay -> "skip: already sent", 0 tin.
//       4. Email: POST /api/subscribe -> thu xac nhan -> bam link -> active. 8. /huy + link huy -> 'unsubscribed' -> "hom sau" khong gui.
//       9. Bot bi chan (403) -> 'unsubscribed'. 10. /homnay tra ban tin theo yeu cau.
//
//   cd web && npm run build && TURSO_DATABASE_URL=... TURSO_AUTH_TOKEN=... \
//     node --no-warnings --import ./tests/register.mjs scripts/push-acceptance.ts [--port 3100] [--out ../docs/v5/phase4/acceptance.json]
import { spawn, type ChildProcess } from "node:child_process";
import { appendFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { createClient } from "@libsql/client/web";

const arg = (name: string, def: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
};
const PORT = Number(arg("port", "3100"));
const OUT = arg("out", "");
const BASE = `http://localhost:${PORT}`;
const dbUrl = process.env.TURSO_DATABASE_URL?.trim();
const dbToken = process.env.TURSO_AUTH_TOKEN?.trim();
if (!dbUrl || !dbToken) {
  console.error("Cần TURSO_DATABASE_URL và TURSO_AUTH_TOKEN (Turso thật hoặc bản giả lập Hrana).");
  process.exit(2);
}
const db = createClient({ url: dbUrl, authToken: dbToken });

const BOT_TOKEN = "123456:acceptance-token";
const HOOK_SECRET = "acceptance-webhook-secret";
const CRON = "acceptance-cron-secret-0123456789";
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
// chat_id rieng cho lan chay nay (khong dung du lieu that tren DB)
const RUN = String(Date.now()).slice(-7);
const CHAT = { me: `77${RUN}1`, other: `77${RUN}2`, blocked: `77${RUN}3`, kicked: `77${RUN}4` };
const EMAIL = `nghiemthu-${RUN}@example.com`;

// ---------------------------------------------------------------- Gia lap Telegram + Resend
type TgCall = { method: string; body: Record<string, unknown> };
const tgCalls: TgCall[] = [];
const mails: { to: string[]; subject: string; text: string; headers?: Record<string, string> }[] = [];

function listen(handler: (method: string, path: string, body: string) => [number, unknown]): Promise<number> {
  return new Promise((resolve) => {
    const srv = http.createServer((rq, rs) => {
      let body = "";
      rq.on("data", (c) => (body += c));
      rq.on("end", () => {
        const [status, json] = handler(rq.method ?? "GET", rq.url ?? "/", body);
        rs.writeHead(status, { "content-type": "application/json" });
        rs.end(JSON.stringify(json));
      });
    });
    srv.listen(0, "127.0.0.1", () => resolve((srv.address() as AddressInfo).port));
    srv.unref();
  });
}

const tgPort = await listen((_m, path, raw) => {
  const m = /^\/bot([^/]+)\/(\w+)$/.exec(path);
  if (!m || m[1] !== BOT_TOKEN) return [401, { ok: false, error_code: 401, description: "Unauthorized" }];
  const body = (raw ? JSON.parse(raw) : {}) as Record<string, unknown>;
  tgCalls.push({ method: m[2], body });
  if (m[2] === "getMe") return [200, { ok: true, result: { id: 1, is_bot: true, username: "trongdai_nghiemthu_bot" } }];
  if (m[2] === "sendMessage" && String(body.chat_id) === CHAT.blocked) return [403, { ok: false, error_code: 403, description: "Forbidden: bot was blocked by the user" }];
  return [200, { ok: true, result: true }];
});
const mailPort = await listen((_m, path, raw) => {
  if (path !== "/emails") return [404, { message: "not found" }];
  mails.push(JSON.parse(raw));
  return [200, { id: `mail-${mails.length}` }];
});

// ---------------------------------------------------------------- next start
const env = {
  ...process.env,
  PORT: String(PORT),
  SITE_URL: BASE,
  CRON_SECRET: CRON,
  TELEGRAM_BOT_TOKEN: BOT_TOKEN,
  TELEGRAM_WEBHOOK_SECRET: HOOK_SECRET,
  TELEGRAM_API_URL: `http://127.0.0.1:${tgPort}`,
  TELEGRAM_BOT_USERNAME: "",
  TELEGRAM_CHANNEL_ID: "",
  RESEND_API_KEY: "re_acceptance",
  RESEND_API_URL: `http://127.0.0.1:${mailPort}`,
  EMAIL_FROM: "Bản tin <bantin@example.com>",
  ADMIN_CHAT_ID: process.env.ADMIN_CHAT_ID || "1",
  NEXT_TELEMETRY_DISABLED: "1",
};
const server: ChildProcess = spawn("npx", ["next", "start", "-H", "127.0.0.1", "-p", String(PORT)], { env, stdio: ["ignore", "pipe", "pipe"], detached: true });
let serverLog = "";
server.stdout?.on("data", (c) => (serverLog += c));
server.stderr?.on("data", (c) => (serverLog += c));
const stop = () => {
  try {
    if (server.pid) process.kill(-server.pid, "SIGTERM");
  } catch {
    /* da dung */
  }
};
process.on("exit", stop);

async function waitUp(): Promise<void> {
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(`${BASE}/robots.txt`, { headers: { "User-Agent": UA } });
      if (r.status < 500) return;
    } catch {
      /* chua len */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`next start không lên sau 60 giây:\n${serverLog.slice(-2000)}`);
}

// ---------------------------------------------------------------- Tien ich
let updateId = 1;
const ip = () => `198.51.100.${(updateId % 250) + 1}`; // moi request 1 IP rieng -> khong dung rate limit theo IP cua middleware
async function webhook(update: Record<string, unknown>): Promise<number> {
  const r = await fetch(`${BASE}/api/telegram/webhook`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": HOOK_SECRET, "x-forwarded-for": ip() },
    body: JSON.stringify({ update_id: updateId++, ...update }),
  });
  return r.status;
}
const from = (id: string) => ({ id: Number(id), is_bot: false, first_name: "Nghiệm thu" });
const say = (chat: string, text: string) => webhook({ message: { message_id: updateId, date: Math.floor(Date.now() / 1000), chat: { id: Number(chat), type: "private" }, from: from(chat), text } });
const press = (chat: string, data: string) => webhook({ callback_query: { id: `cb${updateId}`, from: from(chat), data, message: { message_id: 10, chat: { id: Number(chat), type: "private" } } } });

async function cron(bearer = CRON): Promise<{ status: number; body: Record<string, unknown> }> {
  const r = await fetch(`${BASE}/api/cron/push`, { headers: { Authorization: `Bearer ${bearer}`, "User-Agent": "curl/8.5", "x-forwarded-for": ip() }, signal: AbortSignal.timeout(90_000) });
  updateId++;
  return { status: r.status, body: (await r.json().catch(() => ({}))) as Record<string, unknown> };
}
/** Link trong thu / tin: dieu huong cheo trang tu ung dung khac (KHONG co header bao mat cua dashboard). */
async function openLink(url: string): Promise<{ status: number; location: string }> {
  const r = await fetch(url.replace(/^https?:\/\/[^/]+/, BASE), { redirect: "manual", headers: { "User-Agent": UA, "Sec-Fetch-Site": "cross-site", "Sec-Fetch-Mode": "navigate", "x-forwarded-for": ip() } });
  updateId++;
  return { status: r.status, location: r.headers.get("location") ?? "" };
}
async function sub(channel: string, id: string): Promise<Record<string, unknown> | null> {
  const r = await db.execute({ sql: "SELECT * FROM subscriber WHERE channel = ? AND external_id = ?", args: [channel, id] });
  return (r.rows[0] as unknown as Record<string, unknown>) ?? null;
}
const sentTo = (chat: string) => tgCalls.filter((c) => c.method === "sendMessage" && String(c.body.chat_id) === chat);
const lastTo = (chat: string) => sentTo(chat).at(-1)?.body;
const mine = [CHAT.me, CHAT.other, CHAT.blocked, CHAT.kicked];
const myDigests = () => tgCalls.filter((c) => c.method === "sendMessage" && mine.includes(String(c.body.chat_id)) && /Bản tin sáng/.test(String(c.body.text)) && !/Xác nhận/.test(JSON.stringify(c.body.reply_markup ?? ""))).length;

const checks: { name: string; ok: boolean; detail: string }[] = [];
const check = (name: string, ok: boolean, detail: string) => {
  checks.push({ name, ok, detail });
  console.log(`${ok ? "ĐẠT  " : "TRƯỢT"} ${name} – ${detail}`);
};

// ---------------------------------------------------------------- Kich ban
try {
  await waitUp();
  // Moi nguoi active khac tren DB (neu chay voi Turso that) cung se duoc gui -> chi kiem nguoi cua lan chay nay

  // 1. Token sai
  const before = tgCalls.length;
  const bad = await cron("sai-token");
  check("1. Token cron sai → 401, không gửi", bad.status === 401 && tgCalls.length === before && mails.length === 0, `HTTP ${bad.status}, tin gửi thêm ${tgCalls.length - before}`);

  // 2. Dang ky Telegram -> pending + nut
  await say(CHAT.me, "/start nhantin");
  const confirmMsg = lastTo(CHAT.me);
  const btn = JSON.stringify(confirmMsg?.reply_markup ?? {});
  const cb = /"callback_data":"(sb_[A-Za-z0-9_-]{43})"/.exec(btn)?.[1] ?? "";
  const s1 = await sub("tg", CHAT.me);
  check("2a. /start nhantin → 'pending' + nút xác nhận", s1?.status === "pending" && Boolean(cb), `status=${s1?.status}, callback=${cb ? `sb_…(${cb.length} byte)` : "không có"}`);

  // 3. Nguoi khac bam nut -> tu choi; chu chat bam -> active
  await press(CHAT.other, cb);
  const denied = tgCalls.filter((c) => c.method === "answerCallbackQuery").at(-1)?.body;
  const s2 = await sub("tg", CHAT.me);
  check("3a. Người khác bấm nút (tin chuyển tiếp) → từ chối, vẫn 'pending'", s2?.status === "pending" && /dành cho người đã yêu cầu/.test(String(denied?.text)), `status=${s2?.status}`);
  await press(CHAT.me, cb);
  const s3 = await sub("tg", CHAT.me);
  check("3b. Chủ chat bấm “Xác nhận nhận tin” → 'active'", s3?.status === "active" && Number(s3?.confirmed_at) > 0, `status=${s3?.status}, confirmed_at=${s3?.confirmed_at}`);

  // 2b. pending khong nhan tin: nguoi thu 2 dang ky nhung KHONG xac nhan
  await say(CHAT.other, "/nhantin");

  // 4. Email double opt-in
  const post = await fetch(`${BASE}/api/subscribe`, {
    method: "POST",
    headers: { "content-type": "application/json", "User-Agent": UA, Origin: BASE, "Sec-Fetch-Site": "same-origin", "x-requested-with": "AutoTF-Dashboard", "x-forwarded-for": ip() },
    body: JSON.stringify({ channel: "email", target: EMAIL.toUpperCase() }),
  });
  updateId++;
  const confirmMail = mails.find((m) => m.to.includes(EMAIL));
  const confirmUrl = /https?:\/\/\S+\/api\/subscribe\/confirm\?token=[A-Za-z0-9_-]{43}/.exec(confirmMail?.text ?? "")?.[0] ?? "";
  const e1 = await sub("email", EMAIL);
  check("4a. POST /api/subscribe email → 'pending' + thư xác nhận", post.status === 200 && e1?.status === "pending" && Boolean(confirmUrl), `HTTP ${post.status}, status=${e1?.status}, link=${confirmUrl ? "có" : "không"}`);
  const noHeader = await fetch(`${BASE}/api/subscribe`, { method: "POST", headers: { "content-type": "application/json", "User-Agent": UA, "x-forwarded-for": ip() }, body: JSON.stringify({ channel: "email", target: "x@example.com" }) });
  updateId++;
  check("4b. POST /api/subscribe thiếu header trình duyệt → 403", noHeader.status === 403, `HTTP ${noHeader.status}`);
  const open = await openLink(confirmUrl);
  const e2 = await sub("email", EMAIL);
  check("4c. Bấm link xác nhận từ ứng dụng email → 303 /nhan-tin, 'active'", open.status === 303 && open.location.includes("/nhan-tin?trang-thai=da-xac-nhan") && e2?.status === "active", `HTTP ${open.status} → ${open.location.replace(BASE, "")}, status=${e2?.status}`);

  // 5. Token sai
  const msgsBefore = tgCalls.length + mails.length;
  const fake = "A".repeat(43);
  const w1 = await openLink(`${BASE}/api/subscribe/confirm?token=${fake}`);
  const w2 = await openLink(`${BASE}/api/subscribe/confirm?token=abc`);
  const w3 = await openLink(`${BASE}/api/subscribe/huy?token=${fake}`);
  const hookBad = await fetch(`${BASE}/api/telegram/webhook`, { method: "POST", headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": "sai", "x-forwarded-for": ip() }, body: "{}" });
  check("5. Token sai (xác nhận / huỷ / webhook) → 404/404/404/401, không gửi gì", w1.status === 404 && w2.status === 404 && w3.status === 404 && hookBad.status === 401 && tgCalls.length + mails.length === msgsBefore, `${w1.status}/${w2.status}/${w3.status}/${hookBad.status}`);

  // 9 (chuan bi). Nguoi da xac nhan roi chan bot
  await say(CHAT.blocked, "/nhantin");
  const cbBlocked = /"callback_data":"(sb_[A-Za-z0-9_-]{43})"/.exec(JSON.stringify(lastTo(CHAT.blocked)?.reply_markup ?? {}))?.[1];
  // Tin xac nhan toi CHAT.blocked bi 403 o gia lap -> lay token tu DB (mo phong nguoi do bam nut truoc khi chan)
  const tokBlocked = cbBlocked ?? `sb_${String((await sub("tg", CHAT.blocked))?.token)}`;
  await press(CHAT.blocked, tokBlocked);

  // 6. Cron lan 1
  const r1 = await cron();
  const digestMe = lastTo(CHAT.me);
  const lines = String(digestMe?.text ?? "").split("\n").length;
  const digestMail = mails.filter((m) => m.to.includes(EMAIL)).at(-1);
  const sentOther = sentTo(CHAT.other).filter((c) => /Bản tin sáng 0|Bản tin sáng [0-3]/.test(String(c.body.text))).length;
  check(
    "6. Cron lần 1 → gửi người active, bỏ qua 'pending'; tin 5–8 dòng có link huỷ",
    r1.status === 200 && /Bản tin sáng \d{2}\/\d{2}\/\d{4}/.test(String(digestMe?.text)) && lines >= 5 && lines <= 8 && /api\/subscribe\/huy\?token=/.test(String(digestMe?.text)) && sentOther === 0 && /Huỷ nhận tin: http/.test(digestMail?.text ?? "") && Boolean(digestMail?.headers?.["List-Unsubscribe"]),
    `HTTP ${r1.status}, sent=${r1.body.sent} gone=${r1.body.gone} skipped=${r1.body.skipped}, tin ${lines} dòng, email có link huỷ=${/Huỷ nhận tin/.test(digestMail?.text ?? "")}`,
  );
  const sb = await sub("tg", CHAT.blocked);
  check("9. Người nhận chặn bot (Telegram 403) → 'unsubscribed'", sb?.status === "unsubscribed", `status=${sb?.status}`);

  // 7. Cron lan 2 cung ngay
  const digestsAfter1 = myDigests();
  const mailsAfter1 = mails.length;
  const r2 = await cron();
  const log2 = (r2.body.log as string[] | undefined) ?? [];
  check("7. Cron lần 2 cùng ngày → “skip: already sent”, 0 tin trùng", r2.status === 200 && Number(r2.body.sent) === 0 && myDigests() === digestsAfter1 && mails.length === mailsAfter1 && log2.some((l) => l.startsWith("skip: already sent")), `HTTP ${r2.status}, log="${log2.join(" | ")}"`);

  // 10. /homnay
  const n0 = sentTo(CHAT.me).length;
  await say(CHAT.me, "/homnay");
  const today = lastTo(CHAT.me);
  check("10. /homnay → gửi lại bản hôm nay theo yêu cầu", sentTo(CHAT.me).length === n0 + 1 && /Bản tin sáng/.test(String(today?.text)), `${String(today?.text ?? "").split("\n").length} dòng`);

  // 8. Huy
  await say(CHAT.me, "/huy");
  const unsubUrl = /https?:\/\/\S+\/api\/subscribe\/huy\?token=[A-Za-z0-9_-]{43}/.exec(digestMail?.text ?? "")?.[0] ?? "";
  const u = await openLink(unsubUrl);
  const [m1, m2] = [await sub("tg", CHAT.me), await sub("email", EMAIL)];
  check("8a. /huy (Telegram) + link huỷ (email) → 'unsubscribed'", m1?.status === "unsubscribed" && m2?.status === "unsubscribed" && u.status === 303, `tg=${m1?.status}, email=${m2?.status}, link HTTP ${u.status}`);
  // Mo phong "hom sau": dua last_sent_day cua nguoi trong lan chay nay ve qua khu roi chay cron
  await db.execute({ sql: "UPDATE subscriber SET last_sent_day = '2000-01-01' WHERE external_id IN (?, ?, ?, ?, ?)", args: [...mine, EMAIL] });
  const d0 = myDigests();
  const m0 = mails.length;
  const r3 = await cron();
  check("8b. Cron “hôm sau” → không gửi cho người đã huỷ", r3.status === 200 && myDigests() === d0 && mails.length === m0, `HTTP ${r3.status}, tin thêm=${myDigests() - d0}, thư thêm=${mails.length - m0}`);

  // my_chat_member kicked
  await say(CHAT.kicked, "/nhantin");
  await press(CHAT.kicked, `sb_${String((await sub("tg", CHAT.kicked))?.token)}`);
  await webhook({ my_chat_member: { chat: { id: Number(CHAT.kicked), type: "private" }, from: from(CHAT.kicked), date: 0, old_chat_member: { status: "member" }, new_chat_member: { status: "kicked" } } });
  const k = await sub("tg", CHAT.kicked);
  check("9b. Chặn bot (my_chat_member kicked) → 'unsubscribed'", k?.status === "unsubscribed", `status=${k?.status}`);

  const summary = { sentFirstRun: Number(r1.body.sent), skipDuplicate: log2.some((l) => l.startsWith("skip: already sent")), digestLines: lines, digestSample: String(digestMe?.text ?? "") };
  if (OUT) writeFileSync(OUT, `${JSON.stringify({ at: new Date().toISOString(), checks, summary }, null, 2)}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, ["| Kiểm tra | Kết quả | Chi tiết |", "|---|---|---|", ...checks.map((c) => `| ${c.name} | ${c.ok ? "ĐẠT" : "TRƯỢT"} | ${c.detail} |`)].join("\n") + "\n");
  console.log(`\nTin mẫu gửi ${CHAT.me}:\n${summary.digestSample}`);
} catch (err) {
  check("Kịch bản chạy hết", false, err instanceof Error ? err.message : String(err));
} finally {
  stop();
}
const fail = checks.filter((c) => !c.ok).length;
console.log(`\n${checks.length - fail}/${checks.length} ĐẠT`);
if (fail) console.log(serverLog.split("\n").filter((l) => /push|newsletter|telegram|error/i.test(l)).slice(-30).join("\n"));
process.exit(fail ? 1 : 0);
