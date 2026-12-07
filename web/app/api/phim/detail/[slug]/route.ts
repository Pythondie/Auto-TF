// GET /api/phim/detail/[slug] -> PhimDetail (shape chuan). Slug sai dinh dang -> 400; khong co / bi han che -> 404.
import { guardRead } from "@/lib/server";
import { DETAIL_TTL, getDetail } from "@/lib/phim/data";
import { isSlug } from "@/lib/phim/params";
import { badRequest, phimError, phimJson } from "../../_shared";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const denied = guardRead(request);
  if (denied) return denied;
  const { slug } = await params;
  if (!isSlug(slug)) return badRequest("Mã phim không hợp lệ.");
  try {
    return phimJson(await getDetail(slug), DETAIL_TTL);
  } catch (err) {
    return phimError(err);
  }
}
