// Trinh gia lap - ngat ket noi (CHI admin): thu hoi moi link stream (dong viewer ngay) roi xoa may (giai phong slot,
// dung tinh gio chay). POST { sandboxId } -> { success: true }. Chi xoa may do trinh gia lap tao (metadata via=emulator).
import { NextResponse } from "next/server";
import { instaboxConfigured } from "@/lib/instabox";
import { emulatorError, stopEmulator, validMachineId } from "@/lib/sandbox-emulator";
import { guardMutation, requireAdmin } from "@/lib/server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const json = (data, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
  const notAdmin = await requireAdmin(request);
  if (notAdmin) return notAdmin;
  if (!instaboxConfigured()) return json({ error: "Chưa cấu hình INSTABOX_API_KEY trên server", code: "not_configured" }, 503);

  let body;
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const sandboxId = String(body?.sandboxId || "");
  if (!validMachineId(sandboxId)) return json({ error: "sandboxId không hợp lệ", code: "bad_request" }, 400);
  try {
    const r = await stopEmulator(sandboxId);
    return json({ success: true, alreadyGone: Boolean(r.alreadyGone) });
  } catch (err) {
    return emulatorError(err);
  }
}
