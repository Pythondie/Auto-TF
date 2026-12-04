import { NextResponse } from "next/server";
import { dbConfigured } from "@/lib/db";
import { MemberError, claimLogin, publicUser, setMemberSession } from "@/lib/members";
import { guardMutation } from "@/lib/server";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Trinh duyet hoi: nguoi dung da bam Start trong bot chua? { challenge } ->
 *  - { status: "pending" }            : chua (chua bam Start / chua chon ma so)
 *  - 410                              : het han / nguoi dung chon sai ma / bam "Khong phai toi" (link da huy)
 *  - { status: "done", user } + cookie: da xac nhan -> dang nhap thanh vien (cookie HttpOnly)
 */
export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
  if (!dbConfigured()) return NextResponse.json({ error: "Chưa cấu hình Turso" }, { status: 503, headers: NO_STORE });
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400, headers: NO_STORE });
  }
  try {
    const result = await claimLogin(body?.challenge);
    if (result.status !== "done") return NextResponse.json({ status: "pending" }, { headers: NO_STORE });
    const res = NextResponse.json({ status: "done", user: publicUser(result.user) }, { headers: NO_STORE });
    setMemberSession(res, result.user, request);
    return res;
  } catch (err) {
    if (err instanceof MemberError) return NextResponse.json({ error: err.message }, { status: err.status, headers: NO_STORE });
    console.error(`[tglogin] claim: ${err?.message || err}`);
    return NextResponse.json({ error: "Không kiểm tra được đăng nhập (Turso lỗi) – thử lại sau." }, { status: 503, headers: NO_STORE });
  }
}
