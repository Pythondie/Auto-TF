// Trinh gia lap - khoi dong (CHI admin). Client goi route noi bo nay; server goi InstaBox bang khoa trong env.
//  GET  -> trang thai truoc khi khoi dong: snapshot, han ngach (con bao nhieu luot), phien dang mo.
//  POST { snapshotId? } -> tao may tu snapshot + bat desktop -> { iframeUrl, sandboxId, expiresAt } (200)
//       hoac { pending, sandboxId, phase } (202): may dang len -> client gui lai POST { sandboxId } (khong ton luot).
//  POST { sandboxId } -> ket noi lai / tiep tuc 1 phien dang do.
import { NextResponse } from "next/server";
import { instaboxConfigured } from "@/lib/instabox";
import { emulatorError, emulatorStatus, launchEmulator } from "@/lib/sandbox-emulator";
import { clientIp, guardMutation, guardRead, requireAdmin, sendTelegram } from "@/lib/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };
const json = (data, status = 200) => NextResponse.json(data, { status, headers: NO_STORE });
// Thong bao Telegram (tuy chon): toi da 4 giay, loi khong anh huong ket qua
const notify = (text) => Promise.race([sendTelegram(text).catch(() => {}), new Promise((ok) => setTimeout(ok, 4000))]);
const notConfigured = () => json({ error: "Chưa cấu hình INSTABOX_API_KEY trên server", code: "not_configured" }, 503);

export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  const notAdmin = await requireAdmin(request);
  if (notAdmin) return notAdmin;
  if (!instaboxConfigured()) return json({ configured: false });
  try {
    return json(await emulatorStatus());
  } catch (err) {
    return emulatorError(err);
  }
}

export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
  const notAdmin = await requireAdmin(request);
  if (notAdmin) return notAdmin;
  if (!instaboxConfigured()) return notConfigured();

  let body;
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const resume = typeof body?.sandboxId === "string" && body.sandboxId !== "";
  try {
    const result = await launchEmulator({
      sandboxId: resume ? body.sandboxId : undefined,
      snapshotId: typeof body?.snapshotId === "string" ? body.snapshotId : undefined,
    });
    if (!resume) {
      await notify(`🖥️ Trình giả lập: admin khởi động máy ${result.sandboxId} (IP: ${clientIp(request)})`);
    }
    if (result.pending) return json({ pending: true, sandboxId: result.sandboxId, phase: result.phase }, 202);
    return json({ iframeUrl: result.iframeUrl, sandboxId: result.sandboxId, expiresAt: result.expiresAt });
  } catch (err) {
    return emulatorError(err);
  }
}
