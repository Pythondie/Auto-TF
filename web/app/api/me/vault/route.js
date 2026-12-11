import { NextResponse } from "next/server";
import { dbConfigured } from "@/lib/db";
import { MemberError, VAULT_MAX_BYTES, readUserVault, requireApproved, writeUserVault } from "@/lib/members";
import { guardMutation, guardRead } from "@/lib/server";
import { VaultError, parseBackup } from "@/lib/vault-schema";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

const NO_STORE = { "Cache-Control": "no-store" };
const fail = (status, error) => NextResponse.json({ error }, { status, headers: NO_STORE });

function dbFail(err, label) {
  if (err instanceof MemberError) return fail(err.status, err.message);
  console.error(`[me/vault] ${label}: ${err?.message || err}`);
  return fail(503, "Không kết nối được Turso – thử lại sau.");
}

/** Thanh vien da duyet: tai ban sao luu Cloud (phim / bookmark / lich su da luu tren trinh duyet). */
export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  if (!dbConfigured()) return fail(503, "Chưa cấu hình Turso");
  try {
    const { access, denied: notApproved } = await requireApproved(request);
    if (notApproved) return notApproved;
    const saved = await readUserVault(access.user.id);
    if (!saved) return NextResponse.json({ empty: true }, { headers: NO_STORE });
    const { tables, skipped } = parseBackup({ tables: saved.tables }); // kiem tra lai truoc khi tra ve
    return NextResponse.json({ empty: false, tables, skipped, size: saved.size, updatedAt: saved.updatedAt }, { headers: NO_STORE });
  } catch (err) {
    return dbFail(err, "read");
  }
}

/** Thanh vien da duyet: ghi de ban sao luu Cloud bang du lieu hien co tren trinh duyet (chi khi bam nut). */
export async function POST(request) {
  const denied = guardMutation(request);
  if (denied) return denied;
  if (!dbConfigured()) return fail(503, "Chưa cấu hình Turso");
  const raw = await request.text();
  if (raw.length > VAULT_MAX_BYTES * 2) return fail(413, `Dữ liệu quá lớn (tối đa ${VAULT_MAX_BYTES / 1024} KB)`);
  try {
    const { access, denied: notApproved } = await requireApproved(request);
    if (notApproved) return notApproved;
    let parsed;
    try {
      parsed = parseBackup(raw);
    } catch (err) {
      return fail(400, err instanceof VaultError ? err.message : "JSON không hợp lệ");
    }
    const saved = await writeUserVault(access.user.id, parsed.tables);
    const count = Object.values(parsed.tables).reduce((n, list) => n + list.length, 0);
    return NextResponse.json({ ok: true, count, skipped: parsed.skipped, ...saved }, { headers: NO_STORE });
  } catch (err) {
    return dbFail(err, "write");
  }
}
