import { NextResponse } from "next/server";
import { configStatus, csrfToken, guardRead, roleOf, setCsrfCookie } from "@/lib/server";

export const dynamic = "force-dynamic";

// Quyen hien tai (admin / guest) + cap CSRF token cho cac request POST tiep theo
export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;

  const config = configStatus();
  let csrf = null;
  if (config.github && config.telegram) csrf = csrfToken(request);

  const role = await roleOf(request);
  const res = NextResponse.json({
    role,
    authenticated: role === "admin",
    config,
    csrfToken: csrf?.token || null,
  });
  if (csrf?.isNew) setCsrfCookie(res, csrf.token);
  return res;
}
