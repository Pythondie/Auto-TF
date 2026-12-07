// Goi /api/phim/* tu trinh duyet: header chong bot cua site, loi -> cau tieng Viet than thien (khong URL / stack).
import { CLIENT_HEADER, CLIENT_HEADER_VALUE } from "@/lib/site";
import type { PhimList } from "./types";

export type PhimFetchErrorKind = "offline" | "timeout" | "notfound" | "upstream" | "maintenance" | "busy" | "unknown";

export const FRIENDLY: Record<PhimFetchErrorKind, string> = {
  offline: "Mất kết nối mạng – kiểm tra Wi-Fi hoặc 4G rồi thử lại nhé.",
  timeout: "Nguồn phim phản hồi quá chậm – thử lại sau ít phút nhé.",
  notfound: "Không tìm thấy dữ liệu phim.",
  upstream: "Nguồn phim đang gặp sự cố – thử lại sau ít phút nhé.",
  maintenance: "Nguồn đang bảo trì, thử lại sau",
  busy: "Bạn thao tác hơi nhanh – đợi vài giây rồi thử lại nhé.",
  unknown: "Có lỗi khi tải danh sách phim – thử lại nhé.",
};

export class PhimFetchError extends Error {
  readonly kind: PhimFetchErrorKind;
  constructor(kind: PhimFetchErrorKind) {
    super(FRIENDLY[kind]);
    this.name = "PhimFetchError";
    this.kind = kind;
  }
}

const KIND_BY_CODE: Record<string, PhimFetchErrorKind> = { UPSTREAM_TIMEOUT: "timeout", NOT_FOUND: "notfound", UPSTREAM_ERROR: "upstream", MAINTENANCE: "maintenance" };

export async function fetchPhimList(search: string, signal?: AbortSignal): Promise<PhimList> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) throw new PhimFetchError("offline");
  let res: Response;
  try {
    res = await fetch(`/api/phim/list${search}`, { headers: { [CLIENT_HEADER]: CLIENT_HEADER_VALUE }, credentials: "same-origin", signal });
  } catch (err) {
    if ((err as { name?: string })?.name === "AbortError") throw err;
    throw new PhimFetchError("offline");
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch { /* bo qua */ }
  if (!res.ok) {
    const code = String((data as { error?: unknown } | null)?.error ?? "");
    throw new PhimFetchError(res.status === 429 ? "busy" : KIND_BY_CODE[code] ?? "unknown");
  }
  const list = data as PhimList | null;
  if (!list || !Array.isArray(list.items) || !list.pagination) throw new PhimFetchError("unknown");
  return list;
}
