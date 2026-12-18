// Kiem tra dau vao dung chung cho /api/* (lop 2 sau middleware):
//  - Gioi han than request 32 KB (doc thuc te, khong tin Content-Length - chunked van bi chan)
//  - Xac thuc schema bang zod/mini (~5 KB gzip, CHI chay server - 0 byte vao bundle trinh duyet)
//  - Loi tra { error: <cau tieng Viet cho UI>, code: <MA_MAY> } - UI hien `error`, khong bao gio lo loi tho
//  - Form cong khai: honeypot (o an `hp` phai rong) + thoi gian dien form >= 2 giay (`t`, ms)
import { NextResponse } from "next/server";
import * as z from "zod/mini";

export const MAX_BODY_BYTES = 32 * 1024;
export const MIN_FORM_MS = 2000;

const NO_STORE = { "Cache-Control": "no-store" } as const;

export type ApiErrorCode = "payload_too_large" | "bad_json" | "invalid_input" | "bot_suspected" | "too_fast";

const MESSAGES: Record<ApiErrorCode, string> = {
  payload_too_large: "Dữ liệu gửi lên quá lớn.",
  bad_json: "Dữ liệu gửi lên không hợp lệ – hãy tải lại trang rồi thử lại.",
  invalid_input: "Thông tin chưa hợp lệ – kiểm tra lại rồi thử lại.",
  bot_suspected: "Yêu cầu bị từ chối – hãy tải lại trang rồi thử lại.",
  too_fast: "Bạn thao tác hơi nhanh – đợi một giây rồi thử lại.",
};

export function apiError(status: number, code: ApiErrorCode, message?: string): NextResponse {
  return NextResponse.json({ error: message || MESSAGES[code], code }, { status, headers: NO_STORE });
}

export type ParseResult<T> = { ok: true; data: T } | { ok: false; response: NextResponse };

/**
 * Doc than request dang chu, dem BYTE thuc te theo luong (khong tin Content-Length, chunked van bi cat ngay khi vuot).
 * Tra chuoi, "too_large" (vuot maxBytes) hoac "bad_body" (loi doc / ngat ket noi).
 */
export async function readTextLimited(request: Request, maxBytes: number): Promise<string | "too_large" | "bad_body"> {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > maxBytes) return "too_large";
  const reader = request.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  const parts: string[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => {});
        return "too_large";
      }
      parts.push(decoder.decode(value, { stream: true }));
    }
    parts.push(decoder.decode());
  } catch {
    return "bad_body";
  }
  return parts.join("");
}

/** Doc than JSON <= maxBytes roi kiem schema. */
export async function readJson<T>(request: Request, schema: z.ZodMiniType<T>, maxBytes = MAX_BODY_BYTES): Promise<ParseResult<T>> {
  const text = await readTextLimited(request, maxBytes);
  if (text === "too_large") return { ok: false, response: apiError(413, "payload_too_large") };
  if (text === "bad_body") return { ok: false, response: apiError(400, "bad_json") };
  let raw: unknown;
  try { raw = text ? JSON.parse(text) : {}; } catch { return { ok: false, response: apiError(400, "bad_json") }; }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { ok: false, response: apiError(400, "invalid_input") };
  return { ok: true, data: parsed.data };
}

/** Truong chong bot cho form cong khai - ghep vao schema cua route. */
export const formFields = {
  hp: z.optional(z.string().check(z.maxLength(200))),
  t: z.optional(z.number()),
};

/** null = hop le; nguoc lai response loi. Thieu `t` = client cu / bot -> tu choi (yeu cau tai lai trang). */
export function formGuard(body: { hp?: string; t?: number }): NextResponse | null {
  if (body.hp) return apiError(400, "bot_suspected");
  if (typeof body.t !== "number" || !Number.isFinite(body.t)) return apiError(400, "bot_suspected");
  if (body.t < MIN_FORM_MS) return apiError(429, "too_fast");
  return null;
}
