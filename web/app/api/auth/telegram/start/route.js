import { NextResponse } from "next/server";
import { dbConfigured } from "@/lib/db";
import { LOGIN_TTL_SECONDS, MemberError, createLoginToken } from "@/lib/members";
import { clientIp, guardMutation } from "@/lib/server";
import { botToken, botUsername } from "@/lib/telegram";
import { throttle } from "@/lib/throttle";
import * as z from "zod/mini";
import { formFields, formGuard, readJson } from "@/lib/api-guard";

const Body = z.object({ ...formFields });

export const dynamic = "force-dynamic";
export const maxDuration = 15;

const NO_STORE = { "Cache-Control": "no-store" };
const fail = (status, error, extra = {}) => NextResponse.json({ error, ...extra }, { status, headers: NO_STORE });

/** Tao link dang nhap thanh vien: t.me/<bot>?start=<token>. Tra { link, challenge, match, expiresIn }. */
export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
  const parsed = await readJson(request, Body);
  if (!parsed.ok) return parsed.response;
  const botDenied = formGuard(parsed.data);
  if (botDenied) return botDenied;
  if (!dbConfigured() || !botToken()) return fail(503, "Đăng nhập thành viên chưa sẵn sàng (thiếu Turso / bot Telegram).");

  const slot = throttle(`tglogin:${clientIp(request)}`, 6, 10 * 60_000);
  if (!slot.ok) return fail(429, "Bạn tạo link quá nhiều lần – đợi vài phút.", { retryAfter: slot.retryAfter });

  let username;
  try {
    username = await botUsername();
  } catch (err) {
    console.error(`[tglogin] getMe: ${err?.message || err}`);
    return fail(502, "Không kết nối được bot Telegram – thử lại sau.");
  }
  if (!username) return fail(503, "Bot Telegram chưa có username.");

  try {
    const { token, challenge, match } = await createLoginToken({ ip: clientIp(request), ua: request.headers.get("user-agent") });
    return NextResponse.json(
      // match: ma so 2 chu so - nguoi dung chon dung ma nay trong bot (chong lua gui link dang nhap ho)
      { link: `https://t.me/${username}?start=${token}`, bot: username, challenge, match, expiresIn: LOGIN_TTL_SECONDS },
      { headers: NO_STORE },
    );
  } catch (err) {
    if (err instanceof MemberError) return fail(err.status, err.message);
    console.error(`[tglogin] create: ${err?.message || err}`);
    return fail(503, "Không tạo được link đăng nhập (Turso lỗi) – thử lại sau.");
  }
}
