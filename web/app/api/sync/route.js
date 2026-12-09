import { NextResponse } from "next/server";
import { applyOps, dbConfigured, readAll, readPublic } from "@/lib/db";
import { MemberError, applyUserVaultOps, readUserVault, requireCloud } from "@/lib/members";
import { guardMutation, guardRead } from "@/lib/server";
import { VaultError, cleanOps, parseBackup } from "@/lib/vault-schema";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

const NO_STORE = { "Cache-Control": "no-store" };
// Ban cong khai cho khach: Edge Cache cua Vercel giu 30 giay (moi URL chi ~2 lan goi function / phut
// du bao nhieu khach), phuc vu ban cu toi 5 phut trong luc lam moi nen / khi Turso cham.
const PUBLIC_CACHE = { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=300" };

function fail(err, label) {
  if (err instanceof VaultError) return NextResponse.json({ error: err.message }, { status: 400, headers: NO_STORE });
  if (err instanceof MemberError) return NextResponse.json({ error: err.message, ...err.extra }, { status: err.status, headers: NO_STORE });
  const cause = err?.cause ? ` (${err.cause.code || err.cause.message || err.cause})` : "";
  console.error(`[sync] ${label}: ${err?.message || err}${cause}`);
  // `code` = ma loi libSQL ngan (vd. SERVER_ERROR, URL_INVALID) - khong chua secret, giup chan doan cau hinh
  const code = String(err?.code || err?.cause?.code || "UNKNOWN").replace(/[^\w.-]/g, "").slice(0, 40);
  return NextResponse.json({ error: "Không kết nối được Turso – dữ liệu vẫn được giữ cục bộ", code }, { status: 503, headers: NO_STORE });
}

/**
 * Phan quyen du lieu Turso:
 *  - GET /api/sync?scope=public : danh muc kenh / phim DUNG CHUNG do admin quan ly (chi doc, cache CDN s-maxage=30).
 *    Khong phai du lieu ca nhan -> ai cung doc duoc. URL rieng (co query) de ban cache khong de len ban rieng tu.
 *  - GET/POST /api/sync         : du lieu CA NHAN tren Cloud - CHI admin va thanh vien DA DUOC DUYET:
 *      admin    -> bang chung media_items / browser_bookmarks / tool_history
 *      thanh vien da duyet -> kho rieng cua tai khoan (user_vault)
 *    Thanh vien cho duyet / bi tu choi va khach -> 403: du lieu chi luu localStorage cua trinh duyet.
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
  if (!dbConfigured()) {
    // Khong co Turso: van chan khach / thanh vien thuong (khong lo cau hinh cho ho)
    return request.cookies.get("atf_session")
      ? NextResponse.json({ configured: false }, { headers: NO_STORE })
      : NextResponse.json({ error: "Lưu dữ liệu lên Cloud cần tài khoản được admin duyệt", role: "guest" }, { status: 403, headers: NO_STORE });
  }
  try {
    const { access, denied: notCloud } = await requireCloud(request);
    if (notCloud) return notCloud;
    if (access.role === "admin") {
      const tables = await readAll();
      return NextResponse.json({ configured: true, scope: "admin", tables, syncedAt: Date.now() }, { headers: NO_STORE });
    }
    const saved = await readUserVault(access.user.id);
    const { tables } = saved ? parseBackup({ tables: saved.tables }) : { tables: null };
    return NextResponse.json({
      configured: true, scope: "member", empty: !saved, tables: tables || { media_items: [], browser_bookmarks: [], tool_history: [] },
      size: saved?.size || 0, syncedAt: Date.now(),
    }, { headers: NO_STORE });
  } catch (err) {
    return fail(err, "read");
  }
}

/** Ghi khi nguoi dung chu dong them / xoa / luu: { ops: [{op:"put",table,item} | {op:"del",table,id}] } */
export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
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
    // Quyen doc tu Turso (bi thu hoi -> 403 ngay ca khi cookie con)
    const { access, denied: notCloud } = await requireCloud(request);
    if (notCloud) return notCloud;
    if (access.role === "admin") {
      const applied = await applyOps(cleanOps(body?.ops));
      return NextResponse.json({ ok: true, scope: "admin", applied, syncedAt: Date.now() }, { headers: NO_STORE });
    }
    const saved = await applyUserVaultOps(access.user.id, body?.ops);
    return NextResponse.json({ ok: true, scope: "member", ...saved, syncedAt: Date.now() }, { headers: NO_STORE });
  } catch (err) {
    return fail(err, "write");
  }
}
