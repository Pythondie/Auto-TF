// GET /api/data/fxbank -> DataResult ty gia BIDV / Techcombank / VietinBank (Phase 3). Logic chung: lib/data/http.ts.
import { dataResponse } from "@/lib/data/http";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

export function GET(request: Request): Promise<Response> {
  return dataResponse(request, "fxbank");
}
