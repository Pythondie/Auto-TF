import { confirmSubscription } from "@/lib/newsletter/subscriber";
import { pushDb } from "@/lib/newsletter/server";
import { linkNotFound, linkOk, linkUnavailable } from "@/lib/newsletter/link-response";

export const dynamic = "force-dynamic";

/** Buoc 2 double opt-in: GET ?token=... -> 'active'. Token sai / da huy -> 404, khong kich hoat, khong gui gi. */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const exec = pushDb();
  if (!exec) return linkUnavailable();
  try {
    const sub = await confirmSubscription(exec, token);
    return sub ? linkOk(request, "da-xac-nhan") : linkNotFound("Link xác nhận đã hết hiệu lực hoặc không đúng. Hãy đăng ký lại.");
  } catch (err) {
    console.error(`[push] xác nhận lỗi – ${err instanceof Error ? err.message : String(err)}`);
    return linkUnavailable();
  }
}
