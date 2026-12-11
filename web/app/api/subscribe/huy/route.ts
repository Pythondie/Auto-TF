import { unsubscribe } from "@/lib/newsletter/subscriber";
import { pushDb } from "@/lib/newsletter/server";
import { linkNotFound, linkOk, linkUnavailable } from "@/lib/newsletter/link-response";

export const dynamic = "force-dynamic";

/** Link huy trong moi tin / thu: GET ?token=... -> 'unsubscribed' (1 cham, khong can dang nhap). Token sai -> 404. */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const exec = pushDb();
  if (!exec) return linkUnavailable();
  try {
    const sub = await unsubscribe(exec, { token });
    return sub ? linkOk(request, "da-huy") : linkNotFound("Link huỷ không đúng. Trong Telegram, bạn có thể gõ /huy.");
  } catch (err) {
    console.error(`[push] huỷ lỗi – ${err instanceof Error ? err.message : String(err)}`);
    return linkUnavailable();
  }
}
