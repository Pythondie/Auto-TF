// POST /api/admin/affiliate/autofill { url, text? } -> goi y thong tin deal tu link Shopee Affiliate (CHI admin + CSRF).
// Giai ma link rut gon + doc metadata trang an toan (chong SSRF) + van ban admin dan (tuy chon, <= 4000 ky tu)
// + AI OpenRouter (key chi o server). KHONG luu deal: chi tra goi y
// { suggestion, filled, warnings, source } de admin kiem tra tren form roi tu bam "Them deal".
import { NextResponse } from "next/server";
import { clientIp, guardMutation, requireAdmin } from "@/lib/server";
import { DealError, LIMITS } from "@/lib/affiliate-rules";
import { autofillDeal } from "@/lib/affiliate-autofill";
import { throttle } from "@/lib/throttle";

export const dynamic = "force-dynamic";
export const maxDuration = 30; // giai ma link / doc trang <= 12s + AI <= 15s

const NO_STORE = { "Cache-Control": "no-store" };
const json = (data, status = 200, headers = {}) => NextResponse.json(data, { status, headers: { ...NO_STORE, ...headers } });
const MAX_BODY = 24 * 1024; // url + van ban dan (4000 ky tu tieng Viet ~ 12 KB UTF-8 / JSON escape)

export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
  const notAdmin = await requireAdmin(request);
  if (notAdmin) return notAdmin;

  // Moi lan goi ton 1 luot AI -> them gioi han rieng (ngoai bucket admintool 40/phut cua middleware)
  const t = throttle(`affiliate-autofill:${clientIp(request)}`, 10, 60_000);
  if (!t.ok) {
    return json({ error: `Bấm hơi nhanh – thử lại sau ${t.retryAfter} giây.`, code: "rate_limited" }, 429, { "Retry-After": String(t.retryAfter) });
  }

  let body;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return json({ error: "Dữ liệu quá lớn", code: "too_large" }, 413);
    body = JSON.parse(text || "{}");
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("not object");
  } catch {
    return json({ error: "JSON không hợp lệ", code: "bad_json" }, 400);
  }

  try {
    if (body.text != null && typeof body.text !== "string") return json({ error: "Văn bản dán phải là chuỗi", code: "bad_text", field: "paste_text" }, 400);
    if (typeof body.text === "string" && body.text.length > LIMITS.paste) {
      return json({ error: `Văn bản dán quá dài (tối đa ${LIMITS.paste} ký tự)`, code: "too_long", field: "paste_text" }, 400);
    }
    return json(await autofillDeal(body.url, { text: body.text || "" }));
  } catch (err) {
    if (err instanceof DealError) return json({ error: err.message, code: err.code, field: err.field }, err.status);
    console.error(`[admin/affiliate/autofill] ${err?.message || err}`);
    return json({ error: "Không tự điền được lúc này – hãy nhập tay.", code: "unavailable" }, 503);
  }
}
