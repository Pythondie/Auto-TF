import { NextResponse } from "next/server";
import { configStatus, isAuthenticated } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET(request) {
  return NextResponse.json({ authenticated: isAuthenticated(request), config: configStatus() });
}
