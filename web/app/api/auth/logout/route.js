import { NextResponse } from "next/server";
import { SESSION_COOKIE, guardMutation, readSession } from "@/lib/server";
import { revokeAllSessions, revokeSession } from "@/lib/session-store";

export const dynamic = "force-dynamic";
export const maxDuration = 10;

/**
 * Dang xuat THAT: thu hoi phien phia server (cookie bi trom / sao chep cung het hieu luc), roi xoa cookie.
 * Body { all: true } -> dang xuat MOI thiet bi cua chu phien (admin: moi phien admin; thanh vien: moi phien cua ho).
 */
export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
  let all = false;
  try {
    all = (await request.json())?.all === true;
  } catch { /* body rong = dang xuat thiet bi nay */ }
  // readSession (khong can activeSession): phien da bi thu hoi thi thu hoi lai cung vo hai
  const s = readSession(request);
  if (s) await (all ? revokeAllSessions(s) : revokeSession(s));
  const res = NextResponse.json({ ok: true, all: Boolean(s && all) }, { headers: { "Cache-Control": "no-store" } });
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0, httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production" });
  return res;
}
