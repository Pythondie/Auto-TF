// Ma rieng mo Cloud Android (ngoai admin).
//  GET            -> { available, granted, admin }   available = admin da dat PHONE_ACCESS_CODE
//  POST { code }  -> dung: cookie quyen HttpOnly 30 ngay -> { ok: true } | sai: 403 | thu qua nhieu: 429
//  DELETE         -> bo quyen tren trinh duyet nay
import { NextResponse, after } from "next/server";
import { clearGrantCookie, codeAttempt, codeMatches, issueGrant, phoneCodeConfigured, phoneGrantOf, setGrantCookie } from "@/lib/phone-access";
import { clientIp, guardMutation, guardRead, roleOf, sendTelegram } from "@/lib/server";
import * as z from "zod/mini";
import { formFields, formGuard, readJson } from "@/lib/api-guard";

const Body = z.object({ code: z.string().check(z.maxLength(128)), ...formFields });

export const dynamic = "force-dynamic";
export const maxDuration = 10;

const NO_STORE = { "Cache-Control": "no-store" };
const json = (data, status = 200, headers = {}) => NextResponse.json(data, { status, headers: { ...NO_STORE, ...headers } });

export async function GET(request) {
  const bad = guardRead(request);
  if (bad) return bad;
  const admin = (await roleOf(request).catch(() => "guest")) === "admin";
  return json({ available: phoneCodeConfigured(), granted: Boolean(phoneGrantOf(request)), admin });
}

export async function POST(request) {
  const bad = guardMutation(request);
  if (bad) return bad;
  if (!phoneCodeConfigured()) return json({ error: "Chưa mở truy cập bằng mã.", code: "code_disabled" }, 503);
  const ip = clientIp(request);
  const limit = codeAttempt(ip);
  if (!limit.ok) {
    return json({ error: `Thử quá nhiều lần – đợi khoảng ${Math.ceil(limit.retryAfter / 60)} phút.`, code: "too_many" }, 429, { "Retry-After": String(limit.retryAfter) });
  }
  const parsed = await readJson(request, Body);
  if (!parsed.ok) return parsed.response;
  const botDenied = formGuard(parsed.data);
  if (botDenied) return botDenied;
  const { code } = parsed.data;
  if (!code || !codeMatches(code)) {
    await new Promise((ok) => setTimeout(ok, 400)); // lam cham do ma
    return json({ error: "Mã không đúng.", code: "code_invalid" }, 403);
  }
  const { gid, token } = issueGrant();
  const res = json({ ok: true });
  setGrantCookie(res, token);
  after(() => sendTelegram(`🔑 Cloud Android: mở khoá bằng mã riêng · phiên ${gid.slice(0, 6)} · IP ${ip}`).catch(() => {}));
  return res;
}

export async function DELETE(request) {
  const bad = guardMutation(request);
  if (bad) return bad;
  const res = json({ ok: true });
  clearGrantCookie(res);
  return res;
}
