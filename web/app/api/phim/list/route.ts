// GET /api/phim/list?page=&cat=&country=&year=&q= -> { items[], pagination } (shape chuan, lib/phim/types.ts).
// Tham so duoc lam sach (page 1..500, q <= 100 ky tu, cat/country dang slug). Loi: 504 / 404 / 502 / 503 (bao tri) co cau truc.
import { guardRead } from "@/lib/server";
import { getList, LIST_TTL } from "@/lib/phim/data";
import { parseListParams } from "@/lib/phim/params";
import { phimError, phimJson } from "../_shared";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

export async function GET(request: Request) {
  const denied = guardRead(request);
  if (denied) return denied;
  const params = parseListParams(new URL(request.url).searchParams);
  try {
    return phimJson(await getList(params), LIST_TTL);
  } catch (err) {
    return phimError(err);
  }
}
