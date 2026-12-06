// Thong bao day "Que sang" 07:00 (Web Push, lib/push):
// GET    /api/push -> { enabled, publicKey } (khoa VAPID cong khai de trinh duyet dang ky).
// POST   /api/push { subscription, prefs?: { chi, menh }, test? } -> luu dang ky (test: gui thu ngay 1 thong bao).
// DELETE /api/push { endpoint } -> huy dang ky.
// Cong khai + CSRF; endpoint chi nhan dich vu push that (chong SSRF), gioi han nhip theo IP.
import { NextResponse } from "next/server";
import { clientIp, guardMutation, guardRead } from "@/lib/server";
import { throttle } from "@/lib/throttle";
import { parseSubscription, pushEnabled, removeSubscription, saveSubscription, sendTest, vapid } from "@/lib/push";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const json = (data, status = 200) => NextResponse.json(data, { status, headers: NO_STORE });

async function readBody(request) {
  const text = await request.text();
  if (text.length > 4096) throw new Error("too_large");
  return JSON.parse(text || "{}");
}

export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  if (!pushEnabled()) return json({ enabled: false });
  return json({ enabled: true, publicKey: vapid().publicKey });
}

export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
  if (!pushEnabled()) return json({ error: "Máy chủ chưa bật thông báo đẩy", code: "push_off" }, 503);
  const t = throttle(`push:${clientIp(request)}`, 10, 10 * 60_000);
  if (!t.ok) return json({ error: "Thao tác hơi nhanh – thử lại sau ít phút.", code: "rate_limited" }, 429);
  let body;
  try {
    body = await readBody(request);
  } catch {
    return json({ error: "Dữ liệu không hợp lệ", code: "bad_json" }, 400);
  }
  const sub = parseSubscription(body);
  if (!sub) return json({ error: "Đăng ký thông báo không hợp lệ", code: "bad_input" }, 400);
  try {
    await saveSubscription(sub);
    if (body.test) {
      const r = await sendTest(sub);
      if (!r.ok) return json({ error: `Dịch vụ thông báo từ chối (HTTP ${r.status})`, code: "push_failed" }, 502);
    }
    return json({ ok: true });
  } catch (err) {
    console.error(`[push] ${err?.message || err}`);
    return json({ error: "Chưa lưu được đăng ký – thử lại sau.", code: "push_error" }, 502);
  }
}

export async function DELETE(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
  if (!pushEnabled()) return json({ ok: true });
  let body;
  try {
    body = await readBody(request);
  } catch {
    return json({ error: "Dữ liệu không hợp lệ", code: "bad_json" }, 400);
  }
  try {
    await removeSubscription(body.endpoint);
    return json({ ok: true });
  } catch (err) {
    console.error(`[push] ${err?.message || err}`);
    return json({ error: "Chưa hủy được – thử lại sau.", code: "push_error" }, 502);
  }
}
