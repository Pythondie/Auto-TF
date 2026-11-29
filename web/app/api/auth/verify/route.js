import { NextResponse } from "next/server";
import crypto from "node:crypto";
import {
  SESSION_COOKIE, SESSION_DAYS, codeDigest, cookieOptions, guardMutation, sign, verify,
} from "@/lib/server";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }
  const challenge = verify(body?.challenge);
  if (!challenge || challenge.t !== "challenge") {
    return NextResponse.json({ error: "Mã đã hết hạn, hãy yêu cầu mã mới." }, { status: 401 });
  }
  const got = Buffer.from(codeDigest(body?.code, challenge.n));
  const want = Buffer.from(challenge.d);
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) {
    await new Promise((r) => setTimeout(r, 800)); // lam cham do mat ma
    return NextResponse.json({ error: "Mã không đúng." }, { status: 401 });
  }
  const maxAge = SESSION_DAYS * 86400;
  const res = NextResponse.json({ ok: true });
  res.cookies.set(
    SESSION_COOKIE,
    sign({ t: "session", exp: Math.floor(Date.now() / 1000) + maxAge }),
    cookieOptions(maxAge),
  );
  return res;
}
