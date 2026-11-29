import { NextResponse } from "next/server";
import { dbConfigured } from "@/lib/db";
import { MemberError, accessOf } from "@/lib/members";
import { guardMutation, guardRead } from "@/lib/server";
import { closeRoom, createRoom, getRoom, publicRoom, updateRoom } from "@/lib/watch-party";

export const dynamic = "force-dynamic";
export const maxDuration = 10;

const NO_STORE = { "Cache-Control": "no-store" };
const json = (body, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

function fail(err, label) {
  if (err instanceof MemberError) return json({ error: err.message, ...err.extra }, err.status);
  console.error(`[watch-party] ${label}: ${err?.message || err}`);
  return json({ error: "Không kết nối được Turso – thử lại sau." }, 503);
}

const loggedIn = (access) => access.role === "admin" || Boolean(access.user);
const canHost = (access) => access.role === "admin" || access.role === "vip";

/**
 * GET /api/watch-party?room=XXXXXXXX -> trang thai phong (nguoi xem hoi 5 giay / lan).
 * Chi can dang nhap (thanh vien thuong cung xem chung duoc), khong can VIP.
 */
export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  if (!dbConfigured()) return json({ error: "Chưa cấu hình Turso" }, 503);
  try {
    const access = await accessOf(request);
    if (!loggedIn(access)) return json({ error: "Đăng nhập bằng Telegram (trang /pricing) để vào phòng xem chung.", role: access.role }, 401);
    const room = await getRoom(new URL(request.url).searchParams.get("room"));
    if (!room) return json({ error: "Phòng đã đóng hoặc hết hạn." }, 404);
    return json({ room: publicRoom(room, access) });
  } catch (err) {
    return fail(err, "read");
  }
}

/**
 * POST { action: "create", mediaId, linkId, title?, currentTime, isPlaying }  -> VIP / admin tao phong
 * POST { action: "update", room, currentTime, isPlaying, linkId? }           -> chu phong day trang thai
 * POST { action: "close",  room }                                            -> chu phong dong phong
 */
export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
  if (!dbConfigured()) return json({ error: "Chưa cấu hình Turso" }, 503);
  const raw = await request.text();
  if (raw.length > 4096) return json({ error: "Dữ liệu quá lớn" }, 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "JSON không hợp lệ" }, 400);
  }
  try {
    const access = await accessOf(request);
    if (!loggedIn(access)) return json({ error: "Cần đăng nhập.", role: access.role }, 401);
    const action = String(body?.action || "");
    if (action === "create") {
      if (!canHost(access)) return json({ error: "Tạo phòng xem chung dành cho VIP – nâng cấp tại /pricing.", role: access.role }, 402);
      const room = await createRoom(access, body);
      return json({ ok: true, room: publicRoom(room, access) }, 201);
    }
    if (action === "update") {
      const room = await updateRoom(access, body?.room, body);
      return json({ ok: true, throttled: Boolean(room.throttled), room: publicRoom(room, access) });
    }
    if (action === "close") {
      await closeRoom(access, body?.room);
      return json({ ok: true });
    }
    return json({ error: "Hành động không hợp lệ" }, 400);
  } catch (err) {
    return fail(err, "write");
  }
}
