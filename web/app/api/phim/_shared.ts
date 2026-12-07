// Tien ich chung cho /api/phim/*: tra JSON loi co cau truc + header cache. Khong bao gio tra header / URL nguon goc.
import { NextResponse } from "next/server";
import type { PhimApiError } from "@/lib/phim/types";
import { ERROR_MESSAGE, toPhimError } from "@/lib/phim/upstream";

export function phimError(err: unknown): NextResponse<PhimApiError> {
  const e = toPhimError(err);
  return NextResponse.json({ error: e.code, message: ERROR_MESSAGE[e.code] }, { status: e.status, headers: { "Cache-Control": "no-store" } });
}

export function badRequest(message: string): NextResponse<PhimApiError> {
  return NextResponse.json({ error: "BAD_REQUEST", message }, { status: 400, headers: { "Cache-Control": "no-store" } });
}

export function phimJson<T>(data: T, sMaxAge: number): NextResponse<T> {
  return NextResponse.json(data, { headers: { "Cache-Control": `public, max-age=60, s-maxage=${sMaxAge}, stale-while-revalidate=86400` } });
}
