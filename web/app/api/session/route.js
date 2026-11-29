import { NextResponse } from "next/server";
import { configStatus, csrfToken, guardRead, isAuthenticated, setCsrfCookie } from "@/lib/server";

export const dynamic = "force-dynamic";

// Trang thai dang nhap + cap CSRF token cho cac request POST tiep theo
export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;

  const config = configStatus();
  let csrf = null;
  if (config.github && config.telegram) csrf = csrfToken(request);

  const res = NextResponse.json({
    authenticated: isAuthenticated(request),
    config,
    csrfToken: csrf?.token || null,
  });
  if (csrf?.isNew) setCsrfCookie(res, csrf.token);
  return res;
}
