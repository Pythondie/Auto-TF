// POST /api/payment/webhook - nhan bao giao dich (TAT mac dinh); giao dich moi co "ATF <ma don>" -> kich hoat Pro (lib/alerts). Moi logic o lib/payment/provider (kiem thu duoc).
// Chua bat (PAYMENT_WEBHOOK_ENABLED != "1" hoac thieu bi mat) -> 404 cho moi method, khong doc body / DB.
import { NextResponse } from "next/server";
import { handleWebhook, MAX_BODY_BYTES, paymentEnabled } from "@/lib/payment/provider";
import { snapshotDb } from "@/lib/data/snapshot-db";
import { onPayment } from "@/lib/alerts/server";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const notFound = () => NextResponse.json({ error: "Không tìm thấy" }, { status: 404, headers: NO_STORE });

export async function POST(request: Request) {
  if (!paymentEnabled()) return notFound();
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > MAX_BODY_BYTES) return NextResponse.json({ error: "Dữ liệu quá lớn" }, { status: 413, headers: NO_STORE });
  const rawBody = await request.text();
  try {
    const r = await handleWebhook({ headers: request.headers, rawBody }, snapshotDb(), process.env, Date.now(), (ev, memo) =>
      memo.orderId ? onPayment(memo.orderId, ev.amount, ev.transactionId) : Promise.resolve());
    return NextResponse.json(r.body, { status: r.status, headers: NO_STORE });
  } catch (err) {
    console.error(`[payment] webhook lỗi – ${err instanceof Error ? err.message : String(err)}`);
    return NextResponse.json({ error: "Lỗi máy chủ, vui lòng gửi lại sau" }, { status: 500, headers: NO_STORE });
  }
}

export const GET = notFound;
