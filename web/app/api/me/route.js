import { NextResponse } from "next/server";
import { dbConfigured } from "@/lib/db";
import { accessOf, publicUser } from "@/lib/members";
import { latestRequest, paymentConfig, publicPlan, publicRequest } from "@/lib/payments";
import { FREE_LIMITS, VIP_LIMITS } from "@/lib/plans";
import { guardRead, roleOf } from "@/lib/server";
import { botToken } from "@/lib/telegram";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Quyen + goi hien tai cua nguoi dung: { role: guest|user|vip|admin, vip, user, plan, payment, limits }.
 * Trang thai VIP luon doc tu Turso (khong tin du lieu tu trinh duyet).
 */
export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  const plan = publicPlan();
  const base = { plan, loginAvailable: Boolean(botToken() && dbConfigured()), freeLimits: FREE_LIMITS, vipLimits: VIP_LIMITS };

  if (!dbConfigured()) {
    const admin = await roleOf(request) === "admin";
    return NextResponse.json({ ...base, role: admin ? "admin" : "guest", vip: admin, user: null, payment: null }, { headers: NO_STORE });
  }
  try {
    const access = await accessOf(request);
    const latest = access.user ? await latestRequest(access.user.id) : null;
    return NextResponse.json({
      ...base,
      role: access.role,
      vip: access.vip,
      user: publicUser(access.user),
      payment: publicRequest(latest, paymentConfig()),
    }, { headers: NO_STORE });
  } catch (err) {
    console.error(`[me] ${err?.message || err}`);
    return NextResponse.json({ ...base, error: "Không đọc được tài khoản (Turso lỗi) – thử lại sau.", role: "guest", vip: false, user: null, payment: null }, { status: 503, headers: NO_STORE });
  }
}
