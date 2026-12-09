import { NextResponse } from "next/server";
import { dbConfigured } from "@/lib/db";
import { MemberError, requireApproved, saveThemeConfig } from "@/lib/members";
import { guardMutation, guardRead } from "@/lib/server";
import { ThemeError, THEME_DEFAULTS } from "@/lib/theme";

export const dynamic = "force-dynamic";
export const maxDuration = 10;

const NO_STORE = { "Cache-Control": "no-store" };
const json = (body, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

function fail(err, label) {
  if (err instanceof ThemeError) return json({ error: err.message }, 400);
  if (err instanceof MemberError) return json({ error: err.message }, err.status);
  console.error(`[me/theme] ${label}: ${err?.message || err}`);
  return json({ error: "Không kết nối được Turso – thử lại sau." }, 503);
}

/** Thanh vien da duyet: theme dang luu (users.theme_config) - null = mac dinh. */
export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  if (!dbConfigured()) return json({ error: "Chưa cấu hình Turso" }, 503);
  try {
    const { access, denied: notApproved } = await requireApproved(request);
    if (notApproved) return notApproved;
    return json({ themeConfig: access.user.theme_config, defaults: THEME_DEFAULTS });
  } catch (err) {
    return fail(err, "read");
  }
}

/** Thanh vien da duyet: luu theme { themeConfig: {...} } (kiem tra nghiem phia server) hoac { themeConfig: null } de ve mac dinh. */
export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
  if (!dbConfigured()) return json({ error: "Chưa cấu hình Turso" }, 503);
  const raw = await request.text();
  if (raw.length > 2048) return json({ error: "Dữ liệu quá lớn" }, 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "JSON không hợp lệ" }, 400);
  }
  try {
    const { access, denied: notApproved } = await requireApproved(request);
    if (notApproved) return notApproved;
    const themeConfig = await saveThemeConfig(access.user.id, body?.themeConfig ?? null);
    return json({ ok: true, themeConfig });
  } catch (err) {
    return fail(err, "write");
  }
}
