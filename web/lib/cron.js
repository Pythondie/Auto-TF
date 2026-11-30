// Xac thuc cac endpoint /api/cron/* (goi tu GitHub Actions theo lich). Chi server.
//
// Header: Authorization: Bearer <CRON_SECRET>
//   - CRON_SECRET dat trong env (Vercel + GitHub Secrets) -> dung gia tri do.
//   - Chua dat -> suy ra tu GH_PAT: sha256("atf-cron:" + GH_PAT) (hex). GH_PAT da co o ca GitHub Secrets
//     (workflow tu tinh cung cong thuc) lan Vercel (deploy truyen vao) -> KHONG can them secret moi.
//     Bam 1 chieu: lo token cron khong lo GH_PAT; doi GH_PAT -> token cron doi theo.
import "server-only";
import crypto from "node:crypto";
import { NextResponse } from "next/server";

const clean = (s) => String(s || "").replace(/\s+/g, "");

export function cronSecret() {
  const explicit = clean(process.env.CRON_SECRET);
  if (explicit) return explicit;
  const pat = clean(process.env.GH_PAT);
  return pat ? crypto.createHash("sha256").update(`atf-cron:${pat}`).digest("hex") : "";
}

/** null = hop le; NextResponse 401 / 503 neu sai / chua cau hinh. So sanh hang thoi gian (chong do thoi gian). */
export function requireCron(request) {
  const secret = cronSecret();
  if (!secret) {
    return NextResponse.json({ error: "Chưa cấu hình CRON_SECRET (hoặc GH_PAT để suy ra)" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const token = clean((request.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""));
  const a = crypto.createHash("sha256").update(token).digest();
  const b = crypto.createHash("sha256").update(secret).digest();
  if (!token || !crypto.timingSafeEqual(a, b)) {
    return NextResponse.json({ error: "Sai hoặc thiếu token cron" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  return null;
}
