// Ma rieng mo Cloud Android (ngoai admin).
//  GET                 -> { available, granted, admin }   available = co ma chung PHONE_ACCESS_CODE hoac Turso (ma admin tao)
//  GET ?codes=1        -> (admin) { codes: [...] }        danh sach ma admin da tao - KHONG co ma that (chi luu hash)
//  POST { code }       -> dung: cookie quyen HttpOnly (toi da 30 ngay, khong qua han ma) -> { ok: true } | sai: 403 | thu qua nhieu: 429
//  POST { action: "create", label?, days?, maxUses? } -> (admin) tao ma -> { code (hien 1 lan), item }
//  POST { action: "revoke", id }                      -> (admin) thu hoi ma -> moi trinh duyet da nhap mat quyen
//  DELETE              -> bo quyen tren trinh duyet nay
import { NextResponse, after } from "next/server";
import { clearGrantCookie, codeAttempt, codeMatches, issueGrant, phoneAccessAvailable, phoneGrantAsync, setGrantCookie } from "@/lib/phone-access";
import { CODE_LIMITS, PhoneCodeError, createPhoneCode, listPhoneCodes, phoneCodesEnabled, redeemPhoneCode, revokePhoneCode } from "@/lib/phone-codes";
import { clientIp, guardMutation, guardRead, roleOf, sendTelegram } from "@/lib/server";
import * as z from "zod/mini";
import { formFields, formGuard, readJson } from "@/lib/api-guard";

const Body = z.object({
  code: z.optional(z.string().check(z.maxLength(128))),
  action: z.optional(z.enum(["create", "revoke"])),
  label: z.optional(z.string().check(z.maxLength(200))),
  days: z.optional(z.number()),
  maxUses: z.optional(z.number()),
  id: z.optional(z.string().check(z.maxLength(40))),
  ...formFields,
});

export const dynamic = "force-dynamic";
export const maxDuration = 10;

const NO_STORE = { "Cache-Control": "no-store" };
const json = (data, status = 200, headers = {}) => NextResponse.json(data, { status, headers: { ...NO_STORE, ...headers } });
// Viec sau phan hoi (Telegram). Ngoai request scope (kiem thu) -> chay ngay, loi bo qua.
const later = (fn) => {
  try {
    after(fn);
  } catch {
    Promise.resolve().then(fn).catch(() => {});
  }
};
const isAdmin = async (request) => (await roleOf(request).catch(() => "guest")) === "admin";
const codeError = (err) => (err instanceof PhoneCodeError
  ? json({ error: err.message, code: err.code }, err.status)
  : json({ error: "Không đọc / ghi được danh sách mã – thử lại sau.", code: "codes_unavailable" }, 503));

export async function GET(request) {
  const bad = guardRead(request);
  if (bad) return bad;
  const admin = await isAdmin(request);
  if (request.nextUrl?.searchParams?.get("codes") === "1") {
    if (!admin) return json({ error: "Chỉ admin xem được danh sách mã.", code: "forbidden" }, 403);
    if (!phoneCodesEnabled()) return json({ enabled: false, codes: [], limits: CODE_LIMITS });
    try {
      return json({ enabled: true, codes: await listPhoneCodes(), limits: CODE_LIMITS });
    } catch (err) {
      return codeError(err);
    }
  }
  const granted = admin ? false : Boolean(await phoneGrantAsync(request).catch(() => null));
  return json({ available: phoneAccessAvailable(), granted, admin });
}

async function adminAction(request, data) {
  if (!(await isAdmin(request))) return json({ error: "Chỉ admin quản lý được mã.", code: "forbidden" }, 403);
  if (!phoneCodesEnabled()) return json({ error: "Cần cấu hình Turso để tạo mã trên web.", code: "codes_disabled" }, 503);
  try {
    if (data.action === "create") {
      const r = await createPhoneCode({ label: data.label, days: data.days, maxUses: data.maxUses });
      return json(r);
    }
    return json(await revokePhoneCode(data.id));
  } catch (err) {
    return codeError(err);
  }
}

export async function POST(request) {
  const bad = guardMutation(request);
  if (bad) return bad;
  const parsed = await readJson(request, Body);
  if (!parsed.ok) return parsed.response;
  const data = parsed.data;
  if (data.action) return adminAction(request, data);

  if (!phoneAccessAvailable()) return json({ error: "Chưa mở truy cập bằng mã.", code: "code_disabled" }, 503);
  const ip = clientIp(request);
  const limit = codeAttempt(ip);
  if (!limit.ok) {
    return json({ error: `Thử quá nhiều lần – đợi khoảng ${Math.ceil(limit.retryAfter / 60)} phút.`, code: "too_many" }, 429, { "Retry-After": String(limit.retryAfter) });
  }
  const botDenied = formGuard(data);
  if (botDenied) return botDenied;
  const code = String(data.code || "");
  let dbCode = null;
  if (code && !codeMatches(code)) {
    try {
      dbCode = await redeemPhoneCode(code);
    } catch {
      return json({ error: "Không kiểm tra được mã – thử lại sau.", code: "codes_unavailable" }, 503);
    }
  }
  if (!code || (!dbCode && !codeMatches(code))) {
    await new Promise((ok) => setTimeout(ok, 400)); // lam cham do ma
    return json({ error: "Mã không đúng, đã hết hạn hoặc hết lượt.", code: "code_invalid" }, 403);
  }
  const { gid, token, maxAge } = issueGrant(Date.now(), dbCode);
  const res = json({ ok: true, expiresAt: dbCode ? dbCode.expiresAt : null });
  setGrantCookie(res, token, maxAge);
  const via = dbCode ? `mã admin tạo${dbCode.label ? ` "${dbCode.label}"` : ""}` : "mã chung";
  later(() => sendTelegram(`🔑 Cloud Android: mở khoá bằng ${via} · phiên ${gid.slice(0, 6)} · IP ${ip}`).catch(() => {}));
  return res;
}

export async function DELETE(request) {
  const bad = guardMutation(request);
  if (bad) return bad;
  const res = json({ ok: true });
  clearGrantCookie(res);
  return res;
}
