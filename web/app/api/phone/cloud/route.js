// Dien thoai ao -> Cloud Android (InstaBox). CHI admin + nguoi da nhap dung MA RIENG (cookie ky HMAC, /api/phone/access;
// ma chung env hoac ma admin tao tren web - thu hoi / het han = mat quyen);
// con lai -> 403 phone_locked (middleware con chan som request khong co cookie phien / cookie ma). Trinh duyet KHONG BAO GIO goi InstaBox: route nay goi bang khoa trong env.
//  GET                                        -> trang thai: han ngach phut / gio / ngay UTC / may, phien cua toi, nguon duoc chon
//  POST { action: "launch", source?, lane? }  -> tao may Android -> { iframeUrl, sandboxId, expiresAt, endsAt } (200) | { pending } (202)
//                                             lane 0/1...: mo nhieu may cung luc -> moi may lay 1 tai khoan con trong khac nhau
//  POST { action: "launch", sandboxId }       -> ket noi lai / tiep tuc phien cua minh (khong ton luot)
//       screen?: "smooth" | "balanced" | "sharp" -> do phan giai man hinh (it diem anh = phan hoi nhanh hon)
//  POST { action: "stop", sandboxId, wipe? }  -> thu hoi link + xoa may -> { success: true }
//                                             may admin duoc giu: chi TAT (du lieu con) -> { success, kept: true }; wipe: true -> xoa han
//  POST { action: "ping", sandboxIds: [] }    -> nhip tim (tab dang xem) -> { ok, touched } - chi ghi Turso, khong goi InstaBox
//  POST { action: "detach", sandboxIds: [] }  -> dong tab / tai lai: giu may 45 giay de ket noi lai roi tu thu hoi
import { NextResponse, after } from "next/server";
import { instaboxConfigured } from "@/lib/instabox";
import { accessOf } from "@/lib/members";
import { phoneGrantAsync } from "@/lib/phone-access";
import { DETACH_GRACE_MS, detachSessions, launchPhone, reapDetached, phoneActor, phoneError, phoneStatus, stopPhone, touchSessions } from "@/lib/cloud-phone";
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
  let access, grant;
  try {
    [access, grant] = await Promise.all([accessOf(request), phoneGrantAsync(request)]);
  } catch {
    return { denied: json({ error: "Không đọc được quyền tài khoản – thử lại sau", code: "access_unavailable" }, 503) };
  }
  try {
    return { actor: phoneActor(access, grant), access };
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

  if (action === "ping" || action === "detach") {
    const ids = Array.isArray(body?.sandboxIds) ? body.sandboxIds.filter((x) => typeof x === "string" && validMachineId(x)).slice(0, 5) : [];
    if (!ids.length) return json({ error: "sandboxIds không hợp lệ", code: "bad_request" }, 400);
    const touched = await (action === "ping" ? touchSessions : detachSessions)(actor, ids).catch(() => null);
    // Tai lai trang -> tab moi gui ping/ket noi lai trong vai giay (xoa dau detach). Khong ai quay lai -> xoa may.
    if (action === "detach" && touched) {
      after(async () => {
        await new Promise((ok) => setTimeout(ok, DETACH_GRACE_MS + 1500));
        await reapDetached(ids).catch(() => null);
      });
    }
    return json({ ok: true, touched: touched ?? null });
  }

  if (action === "stop") {
    if (!validMachineId(sandboxId)) return json({ error: "sandboxId không hợp lệ", code: "bad_request" }, 400);
    try {
      const r = await stopPhone(actor, sandboxId, Date.now(), { wipe: body?.wipe === true });
      return json({ success: true, alreadyGone: Boolean(r.alreadyGone), kept: Boolean(r.kept), pending: Boolean(r.pending) });
    } catch (err) {
      return phoneError(err, actor.role);
    }
  }
  if (action !== "launch") return json({ error: "Thao tác không hợp lệ", code: "bad_request" }, 400);

  try {
    const result = await launchPhone(actor, {
      sandboxId: sandboxId || undefined,
      source: typeof body?.source === "string" ? body.source.slice(0, 80) : undefined,
      screen: ["smooth", "balanced", "sharp"].includes(body?.screen) ? body.screen : undefined,
      lane: Number.isInteger(body?.lane) && body.lane >= 0 && body.lane < 5 ? body.lane : 0,
    });
    if (result.created) {
      const who = actor.role === "admin" ? "admin"
        : `người có mã${access.user ? ` (${access.user.username ? `@${access.user.username}` : access.user.id})` : ""} ${actor.owner}`;
      await notify(`📱 Cloud Android: ${who} mở phiên ${result.sandboxId} (${result.source}) · IP ${clientIp(request)}`);
    }
    if (result.pending) return json({ pending: true, sandboxId: result.sandboxId, phase: result.phase }, 202);
    return json({ iframeUrl: result.iframeUrl, sandboxId: result.sandboxId, expiresAt: result.expiresAt, endsAt: result.endsAt || null });
  } catch (err) {
    return phoneError(err, actor.role);
  }
}
