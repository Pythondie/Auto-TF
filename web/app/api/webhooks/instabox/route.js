// Webhook InstaBox: POST tu server InstaBox khi may / snapshot doi trang thai (Standard Webhooks, ky bang INSTABOX_WEBHOOK_SECRET).
// Middleware bo qua kiem tra trinh duyet cho duong dan nay; xac thuc that su la chu ky HMAC (lib/instabox-webhook.js).
// Tra 2xx trong vai tram ms; Telegram / don dep phien Cloud Android chay sau khi tra loi (after) -> khong vuot 10 giay cua InstaBox.
import { NextResponse, after } from "next/server";
import { MAX_BODY_BYTES, processWebhook } from "@/lib/instabox-webhook";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request) {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > MAX_BODY_BYTES) return NextResponse.json({ error: "payload quá lớn", code: "too_large" }, { status: 413, headers: NO_STORE });
  let rawBody = "";
  try {
    rawBody = await request.text(); // chu ky tinh tren body THO - khong parse truoc
  } catch {
    return NextResponse.json({ error: "không đọc được body", code: "bad_body" }, { status: 400, headers: NO_STORE });
  }
  const { status, body } = await processWebhook({ rawBody, headers: request.headers, defer: (fn) => after(fn) });
  return NextResponse.json(body, { status, headers: NO_STORE });
}

export function GET() {
  return NextResponse.json({ error: "Chỉ nhận POST đã ký từ InstaBox" }, { status: 405, headers: { ...NO_STORE, Allow: "POST" } });
}
