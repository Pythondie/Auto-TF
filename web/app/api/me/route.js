import { NextResponse } from "next/server";
import { dbConfigured } from "@/lib/db";
import { accessOf, publicUser } from "@/lib/members";
import { guardRead, roleOf } from "@/lib/server";
import { botToken } from "@/lib/telegram";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Quyen hien tai: { role: guest|user|admin, approved, user: { status, ... } | null, loginAvailable }.
 * Trang thai duyet luon doc tu Turso (khong tin du lieu tu trinh duyet).
 */
export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  const base = { loginAvailable: Boolean(botToken() && dbConfigured()) };

  if (!dbConfigured()) {
    const admin = await roleOf(request) === "admin";
    return NextResponse.json({ ...base, role: admin ? "admin" : "guest", approved: admin, user: null }, { headers: NO_STORE });
  }
  try {
    const access = await accessOf(request);
    return NextResponse.json({ ...base, role: access.role, approved: access.approved, user: publicUser(access.user) }, { headers: NO_STORE });
  } catch (err) {
    console.error(`[me] ${err?.message || err}`);
    return NextResponse.json({ ...base, error: "Không đọc được tài khoản (Turso lỗi) – thử lại sau.", role: "guest", approved: false, user: null }, { status: 503, headers: NO_STORE });
  }
}
