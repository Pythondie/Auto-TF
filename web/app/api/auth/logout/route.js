import { NextResponse } from "next/server";
import { SESSION_COOKIE, guardMutation } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
