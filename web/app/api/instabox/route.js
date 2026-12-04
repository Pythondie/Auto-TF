import { NextResponse } from "next/server";
import {
  ACTIONS, InstaBoxError, createSandbox, describeError, formatRunSummary, getOperation, ib,
  instaboxConfigured, instaboxStatus, machineAction, onMachine, pickCreateAccount, presets, runInSandbox, slimMachine, validId, withAccount,
} from "@/lib/instabox";
import { recentEvents, webhookConfigured } from "@/lib/instabox-webhook";
import { clientIp, guardMutation, guardRead, requireAdmin, sendTelegram } from "@/lib/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };
const json = (data, status = 200) => NextResponse.json(data, { status, headers: NO_STORE });

/** Loi InstaBox -> HTTP cho trinh duyet (khong lo khoa / request id). 429 kem Retry-After khi vuot han ngach. */
function fail(err) {
  const ib = err instanceof InstaBoxError;
  const status = !ib ? 500
    : err.code === "not_configured" ? 503
    : err.code === "bad_request" ? 400
    : err.code === "timeout" ? 504
    : err.code === "network" ? 502
    : ["rate_limited", "quota_exceeded"].includes(err.code) ? 429
    : err.status === 404 ? 404
    : err.status === 409 ? 409
    : /_key$|missing_scope/.test(err.code) ? 502 // khoa server sai: khong phai loi phien admin
    : 502;
  const res = json({ error: describeError(err), code: ib ? err.code : "internal", retryAfter: ib ? err.retryAfter || null : null }, status);
  if (ib && err.retryAfter) res.headers.set("Retry-After", String(Math.ceil(err.retryAfter)));
  return res;
}

const notify = async (text) => {
  try {
    await sendTelegram(text);
    return true;
  } catch {
    return false;
  }
};

/** GET: trang thai ket noi, may, snapshot, endpoint, han ngach. ?op=<id> -> tien do 1 thao tac (long-poll 6 giay). */
export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  const notAdmin = await requireAdmin(request);
  if (notAdmin) return notAdmin;

  const op = request.nextUrl.searchParams.get("op");
  if (op) {
    if (!instaboxConfigured()) return fail(new InstaBoxError("", { code: "not_configured" }));
    try {
      return json({ operation: await getOperation(op, 6) });
    } catch (err) {
      return fail(err);
    }
  }
  const [status, events] = await Promise.all([instaboxStatus(), recentEvents(8)]);
  // Webhook: chi bao co / chua co secret (khong bao gio tra gia tri) + su kien gan nhat da xac thuc chu ky
  const webhook = { configured: webhookConfigured(), path: "/api/webhooks/instabox", events };
  return json({ ...status, webhook, presets: Object.entries(presets()).map(([id, p]) => ({ id, label: p.label })) });
}

/**
 * POST { action, ... }:
 *  - create { name?, template?, snapshotId?, account?, confirm? } : chon tai khoan con cho (nhieu tai khoan InstaBox), kiem tra
 *    han ngach truoc; het luot -> 429; gan cham gioi han -> { needConfirm }
 *  - start | stop | suspend | resume | delete { id }
 *  - exec { id, preset? | cmd?, timeoutSeconds?, notify? }
 */
export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
  const notAdmin = await requireAdmin(request);
  if (notAdmin) return notAdmin;
  if (!instaboxConfigured()) return fail(new InstaBoxError("", { code: "not_configured" }));

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Dữ liệu không hợp lệ" }, 400);
  }
  const action = String(body?.action || "");
  const ip = clientIp(request);

  try {
    if (action === "create") {
      // Doc han ngach + so may ngay truoc khi tao (timeout ngan) -> chan som / canh bao. Nhieu tai khoan: lay tai khoan con cho
      const snapshotId = body.snapshotId ? String(body.snapshotId) : undefined;
      const { account, quota, gate } = await pickCreateAccount({ account: body.account, snapshotId });
      if (gate.blocked) return json({ error: gate.blocked, code: "quota_blocked", quota, account }, 429);
      const serious = gate.warnings.filter((w) => !w.startsWith("Hạn ngạch đang là ước tính"));
      // Chua tao gi: tra 200 + canh bao de admin xac nhan (bam "Van tao" -> gui lai voi confirm: true)
      if (serious.length && body.confirm !== true) return json({ needConfirm: true, warnings: gate.warnings, quota, account });
      const created = await withAccount(account, () => createSandbox({ name: body.name, template: body.template, snapshotId }));
      await notify(`🧪 InstaBox: admin tạo sandbox "${created.name}" (TK ${account}, IP: ${ip})${serious.length ? `\n⚠️ ${serious.join(" · ")}` : ""}`);
      return json({ ok: true, ...created, warnings: gate.warnings }, 202);
    }

    if (ACTIONS.includes(action)) {
      const id = String(body.id || "");
      if (!validId(id)) return json({ error: "ID máy không hợp lệ" }, 400);
      const operation = await machineAction(id, action);
      if (action === "delete") await notify(`🧹 InstaBox: admin dọn dẹp (xóa) sandbox ${String(body.name || id).slice(0, 60)} (IP: ${ip})`);
      return json({ ok: true, operation }, 202);
    }

    if (action === "exec") {
      const id = String(body.id || "");
      if (!validId(id)) return json({ error: "ID máy không hợp lệ" }, 400);
      // May phai dang chay: bao som thay vi cho exec het gio
      const m = slimMachine(await onMachine(id, () => ib(`/v1/machines/${encodeURIComponent(id)}`, { timeoutMs: 6000 })));
      if (m?.state !== "running") {
        return json({ error: `Máy đang ở trạng thái "${m?.state || "?"}" – khởi động / tiếp tục máy trước khi chạy`, code: "machine_not_running" }, 409);
      }
      const run = await runInSandbox(id, { preset: body.preset ? String(body.preset) : undefined, cmd: body.cmd, timeoutSeconds: body.timeoutSeconds });
      const telegram = body.notify === true ? await notify(formatRunSummary(m.name, run)) : null;
      return json({ ok: run.exitCode === 0 && !run.timedOut, run, machine: m.name, telegram });
    }

    return json({ error: "Thao tác không hợp lệ" }, 400);
  } catch (err) {
    return fail(err);
  }
}
