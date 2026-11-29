import { NextResponse } from "next/server";
import { applyOps, dbConfigured, readAll, readPublic } from "@/lib/db";
import { guardMutation, guardRead, isAdmin, requireAdmin } from "@/lib/server";
import { VaultError, cleanOps } from "@/lib/vault-schema";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

const NO_STORE = { "Cache-Control": "no-store" };
// Ban cong khai cho khach: Edge Cache cua Vercel giu 30 giay (moi URL chi ~2 lan goi function / phut
// du bao nhieu khach), phuc vu ban cu toi 5 phut trong luc lam moi nen / khi Turso cham.
const PUBLIC_CACHE = { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=300" };

function fail(err, label) {
  if (err instanceof VaultError) return NextResponse.json({ error: err.message }, { status: 400, headers: NO_STORE });
  const cause = err?.cause ? ` (${err.cause.code || err.cause.message || err.cause})` : "";
  console.error(`[sync] ${label}: ${err?.message || err}${cause}`);
  // `code` = ma loi libSQL ngan (vd. SERVER_ERROR, URL_INVALID) - khong chua secret, giup chan doan cau hinh
  const code = String(err?.code || err?.cause?.code || "UNKNOWN").replace(/[^\w.-]/g, "").slice(0, 40);
  return NextResponse.json({ error: "Không kết nối được Turso – dữ liệu vẫn được giữ cục bộ", code }, { status: 503, headers: NO_STORE });
}

/**
 * Doc du lieu ban dau (client cache xuong localStorage).
 *  - GET /api/sync?scope=public : AI CUNG DOC DUOC - danh sach kenh / phim dung chung, cache CDN s-maxage=30.
 *    URL rieng (co query) de ban cache cong khai khong bao gio de len ban day du cua admin.
 *  - GET /api/sync              : CHI ADMIN - toan bo media_items, browser_bookmarks, tool_history (no-store).
 */
export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  const { searchParams } = new URL(request.url);
  if (searchParams.get("scope") === "public") {
    if (!dbConfigured()) return NextResponse.json({ configured: false, tables: { media_items: [] } }, { headers: PUBLIC_CACHE });
    try {
      const tables = await readPublic();
      return NextResponse.json({ configured: true, scope: "public", tables, syncedAt: Date.now() }, { headers: PUBLIC_CACHE });
    } catch (err) {
      return fail(err, "read-public");
    }
  }
  if (!isAdmin(request)) return NextResponse.json({ error: "Cần đăng nhập admin", scope: "guest" }, { status: 401, headers: NO_STORE });
  if (!dbConfigured()) return NextResponse.json({ configured: false }, { headers: NO_STORE });

  try {
    const tables = await readAll();
    return NextResponse.json({ configured: true, tables, syncedAt: Date.now() }, { headers: NO_STORE });
  } catch (err) {
    return fail(err, "read");
  }
}

/** Ghi khi nguoi dung chu dong them / xoa / luu: { ops: [{op:"put",table,item} | {op:"del",table,id}] } */
export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
  // Ghi / xoa media_items, browser_bookmarks, tool_history: BAT BUOC phien admin hop le
  const notAdmin = requireAdmin(request);
  if (notAdmin) return notAdmin;
  if (!dbConfigured()) return NextResponse.json({ configured: false, error: "Chưa cấu hình Turso" }, { status: 503, headers: NO_STORE });

  const raw = await request.text();
  if (raw.length > 512 * 1024) return NextResponse.json({ error: "Dữ liệu quá lớn (tối đa 512 KB)" }, { status: 413, headers: NO_STORE });
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "JSON không hợp lệ" }, { status: 400, headers: NO_STORE });
  }
  try {
    const applied = await applyOps(cleanOps(body?.ops));
    return NextResponse.json({ ok: true, applied, syncedAt: Date.now() }, { headers: NO_STORE });
  } catch (err) {
    return fail(err, "write");
  }
}
