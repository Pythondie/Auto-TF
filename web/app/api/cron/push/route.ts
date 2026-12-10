import { NextResponse } from "next/server";
import { requireCron } from "@/lib/cron";
import { vnDay } from "@/lib/data/snapshot";
import { runPush, type Sender } from "@/lib/newsletter/run";
import { emailCap, emailConfigured, emailSender, loadDigest, ownerChannelId, pushDb, telegramSender } from "@/lib/newsletter/server";
import { ensureOwnerChannel, type Channel } from "@/lib/newsletter/subscriber";
import { botToken } from "@/lib/telegram";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Ban tin sang (spec v5 Phase 4.1) - goi tu .github/workflows/push.yml luc 07:30 gio VN (00:30 UTC):
 *   curl -H "Authorization: Bearer $CRON_SECRET" https://diejj.vercel.app/api/cron/push
 * - Token sai / thieu -> 401, KHONG doc DB, KHONG gui.
 * - Du lieu tu Data Cache Phase 1 (getData) + DB lich su; khong co so lieu nao -> khong gui.
 * - Toi da 1 tin / ngay / nguoi (giu cho truoc khi gui); chay lai trong ngay -> "skip: already sent".
 */
async function push(request: Request): Promise<Response> {
  const denied = requireCron(request);
  if (denied) return denied;
  const started = Date.now();
  const exec = pushDb();
  if (!exec) return NextResponse.json({ ok: false, error: "Chưa cấu hình DB (TURSO_DATABASE_URL / TURSO_AUTH_TOKEN)", code: "db_unconfigured" }, { status: 503, headers: NO_STORE });
  try {
    const digest = await loadDigest(started);
    if (!digest) {
      console.log("[push] skip: không có số liệu nào để gửi");
      return NextResponse.json({ ok: true, sent: 0, log: ["skip: không có số liệu"] }, { headers: NO_STORE });
    }
    const owner = ownerChannelId();
    if (owner && botToken()) await ensureOwnerChannel(exec, owner, started);
    const senders: Partial<Record<Channel, Sender>> = {};
    if (botToken()) senders.tg = telegramSender(digest, owner);
    if (emailConfigured()) senders.email = emailSender(digest);
    const r = await runPush({ exec, day: vnDay(started), now: started, senders, caps: { email: emailCap() } });
    for (const line of r.log) console.log(`[push] ${line}`);
    return NextResponse.json({ ok: true, ...r, lines: digest.lines.length, ms: Date.now() - started }, { headers: NO_STORE });
  } catch (err) {
    console.error(`[push] cron lỗi – ${err instanceof Error ? err.message : String(err)}`);
    return NextResponse.json({ ok: false, error: "Không gửi được bản tin, sẽ thử lại ở lượt sau", code: "push_error", ms: Date.now() - started }, { status: 503, headers: NO_STORE });
  }
}

export const GET = push;
export const POST = push;
