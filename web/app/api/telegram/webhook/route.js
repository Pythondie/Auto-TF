import { NextResponse } from "next/server";
import { handleUpdate } from "@/lib/telegram-bot";
import { safeEqual, webhookSecret } from "@/lib/telegram";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Webhook cua bot Telegram (dat bang setWebhook trong workflow deploy, kem secret_token).
 * Telegram gui header X-Telegram-Bot-Api-Secret-Token voi MOI update -> sai / thieu = request gia mao -> 401.
 * Route nay KHONG qua kiem tra header trinh duyet cua middleware (Telegram la server, khong co Origin / CSRF).
 */
export async function POST(request) {
  const secret = webhookSecret();
  const got = request.headers.get("x-telegram-bot-api-secret-token") || "";
  if (!secret || !got || !safeEqual(got, secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE });
  }
  const raw = await request.text();
  if (raw.length > 256 * 1024) return NextResponse.json({ error: "Payload too large" }, { status: 413, headers: NO_STORE });
  let update;
  try {
    update = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400, headers: NO_STORE });
  }
  try {
    await handleUpdate(update);
  } catch (err) {
    // Tra 200 de Telegram khong gui lai update loi mai (lam tac ca hang doi); admin bam lai nut neu can
    console.error(`[telegram] update ${update?.update_id}: ${err?.message || err}`);
  }
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}

export function GET() {
  return NextResponse.json({ error: "Method Not Allowed" }, { status: 405, headers: { ...NO_STORE, Allow: "POST" } });
}
