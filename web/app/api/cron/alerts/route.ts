import { NextResponse } from "next/server";
import { requireCron } from "@/lib/cron";
import { runAlerts } from "@/lib/alerts/server";
import { botToken } from "@/lib/telegram";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Canh bao gia (Task 47) - goi tu .github/workflows/alerts.yml moi 10 phut:
 *   curl -H "Authorization: Bearer $CRON_SECRET" https://diejj.vercel.app/api/cron/alerts
 * - Token sai / thieu -> 401, KHONG doc DB.
 * - Gia lay tu Data Cache (getData) - cung nguon voi trang /gia-vang, /ty-gia.
 * - Moi canh bao "tren / duoi" ban DUNG 1 lan (giu cho bang UPDATE co dieu kien truoc khi gui); chay chong nhau khong gui trung.
 */
async function run(request: Request): Promise<Response> {
  const denied = requireCron(request);
  if (denied) return denied;
  const started = Date.now();
  if (!botToken()) return NextResponse.json({ ok: false, error: "Chưa cấu hình TELEGRAM_BOT_TOKEN", code: "bot_unconfigured" }, { status: 503, headers: NO_STORE });
  try {
    const r = await runAlerts(started);
    if (!r) return NextResponse.json({ ok: false, error: "Chưa cấu hình DB (TURSO_DATABASE_URL / TURSO_AUTH_TOKEN)", code: "db_unconfigured" }, { status: 503, headers: NO_STORE });
    console.log(`[alerts] checked=${r.checked} fired=${r.fired} failed=${r.failed} gone=${r.gone} reminded=${r.reminded} expired=${r.expired}${r.missing.length ? ` missing=${r.missing.join(",")}` : ""}`);
    return NextResponse.json({ ok: true, ...r, ms: Date.now() - started }, { headers: NO_STORE });
  } catch (err) {
    console.error(`[alerts] cron lỗi – ${err instanceof Error ? err.message : String(err)}`);
    return NextResponse.json({ ok: false, error: "Không kiểm tra được cảnh báo, sẽ thử lại ở lượt sau", code: "alerts_error", ms: Date.now() - started }, { status: 503, headers: NO_STORE });
  }
}

export const GET = run;
export const POST = run;
