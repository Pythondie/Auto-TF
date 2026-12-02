// Dien thoai ao -> Cloud Android (InstaBox). CHI VIP con han + admin; khach / thanh vien thuong -> 403 vip_required
// (middleware con chan som request khong co cookie phien). Trinh duyet KHONG BAO GIO goi InstaBox: route nay goi bang khoa trong env.
//  GET                                        -> trang thai: han ngach phut / gio / ngay UTC / may, phien cua toi, nguon duoc chon
//  POST { action: "launch", source? }         -> tao may Android -> { iframeUrl, sandboxId, expiresAt, endsAt } (200) | { pending } (202)
//  POST { action: "launch", sandboxId }       -> ket noi lai / tiep tuc phien cua minh (khong ton luot)
//  POST { action: "stop", sandboxId }         -> thu hoi link + xoa may -> { success: true }
import { NextResponse } from "next/server";
import { instaboxConfigured } from "@/lib/instabox";
import { accessOf } from "@/lib/members";
import { launchPhone, phoneActor, phoneError, phoneStatus, stopPhone } from "@/lib/cloud-phone";
import { validMachineId } from "@/lib/sandbox-emulator";
import { clientIp, guardMutation, guardRead, sendTelegram } from "@/lib/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };
const json = (data, status = 200) => NextResponse.json(data, { status, headers: NO_STORE });
// Thong bao Telegram (tuy chon): toi da 4 giay, loi khong anh huong ket qua
function notify(text) {
  let timer;
  return Promise.race([sendTelegram(text).catch(() => {}), new Promise((ok) => { timer = setTimeout(ok, 4000); })]).finally(() => clearTimeout(timer));
}

/** Quyen: { actor } hoac { denied }. Loi Turso khi doc quyen -> 503 (khong mo khoa nham). */
async function actorOf(request) {
  let access;
  try {
    access = await accessOf(request);
  } catch {
    return { denied: json({ error: "Không đọc được quyền tài khoản – thử lại sau", code: "access_unavailable" }, 503) };
  }
  try {
    return { actor: phoneActor(access), access };
  } catch (err) {
    return { denied: phoneError(err) };
  }
}

const unavailable = (actor) => json(actor.role === "admin"
  ? { error: "Chưa cấu hình INSTABOX_API_KEY trên server", code: "not_configured" }
  : { error: "Cloud Android tạm thời không khả dụng – thử lại sau", code: "unavailable" }, 503);

export async function GET(request) {
  const bad = guardRead(request);
  if (bad) return bad;
  const { actor, denied } = await actorOf(request);
  if (denied) return denied;
  if (!instaboxConfigured()) return actor.role === "admin" ? json({ configured: false, role: actor.role }) : unavailable(actor);
  try {
    return json(await phoneStatus(actor));
  } catch (err) {
    return phoneError(err, actor.role);
  }
}

export async function POST(request) {
  const bad = guardMutation(request);
  if (bad) return bad;
  const { actor, access, denied } = await actorOf(request);
  if (denied) return denied;
  if (!instaboxConfigured()) return unavailable(actor);

  let body;
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const action = String(body?.action || "");
  const sandboxId = typeof body?.sandboxId === "string" ? body.sandboxId : "";

  if (action === "stop") {
    if (!validMachineId(sandboxId)) return json({ error: "sandboxId không hợp lệ", code: "bad_request" }, 400);
    try {
      const r = await stopPhone(actor, sandboxId);
      return json({ success: true, alreadyGone: Boolean(r.alreadyGone) });
    } catch (err) {
      return phoneError(err, actor.role);
    }
  }
  if (action !== "launch") return json({ error: "Thao tác không hợp lệ", code: "bad_request" }, 400);

  try {
    const result = await launchPhone(actor, {
      sandboxId: sandboxId || undefined,
      source: typeof body?.source === "string" ? body.source.slice(0, 80) : undefined,
    });
    if (result.created) {
      const who = actor.role === "admin" ? "admin" : `VIP ${access.user?.username ? `@${access.user.username}` : access.user?.id}`;
      await notify(`📱 Cloud Android: ${who} mở phiên ${result.sandboxId} (${result.source}) · IP ${clientIp(request)}`);
    }
    if (result.pending) return json({ pending: true, sandboxId: result.sandboxId, phase: result.phase }, 202);
    return json({ iframeUrl: result.iframeUrl, sandboxId: result.sandboxId, expiresAt: result.expiresAt, endsAt: result.endsAt || null });
  } catch (err) {
    return phoneError(err, actor.role);
  }
}
