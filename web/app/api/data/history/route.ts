import { historyResponse } from "@/lib/data/history-http";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

export function GET(request: Request): Promise<Response> {
  return historyResponse(request);
}
