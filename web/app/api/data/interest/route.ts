// GET /api/data/interest -> DataResult (spec v5 1.4). Logic chung: lib/data/http.ts.
import { dataResponse } from "@/lib/data/http";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

export function GET(request: Request): Promise<Response> {
  return dataResponse(request, "interest");
}
