// Quan ly Goc Deal / Shopee Affiliate - CHI admin (cookie phien sau OTP Telegram) + chong CSRF.
//  GET                         -> { deals (ca deal tat), settings, categories, hosts, limits, ai (da cau hinh AI chua) }
//  (Tu dien bang AI: POST /api/admin/affiliate/autofill - route rieng)
//  POST   { title, affiliate_url, ... }          -> them deal (201)
//  PATCH  { id, ...truong can sua }               -> sua / bat-tat deal
//  PATCH  { settings: { enabled, vipMode } }      -> cau hinh widget
//  DELETE { id }                                  -> xoa deal
// Moi URL qua checkHttpsUrl (chi https, ten mien cho phep); chu qua cleanText. Loi -> 400 kem `field`.
import { NextResponse } from "next/server";
import { guardMutation, guardRead, requireAdmin } from "@/lib/server";
import {
  affiliateConfigured, allowedHosts, createDeal, deleteDeal, DealError, listAllDeals, saveSettings, updateDeal,
} from "@/lib/affiliate";
import { CATEGORIES, LIMITS, VIP_MODES } from "@/lib/affiliate-rules";
import { aiDiagnostics } from "@/lib/ai";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const json = (data, status = 200) => NextResponse.json(data, { status, headers: NO_STORE });
const MAX_BODY = 16 * 1024;

function fail(err) {
  if (err instanceof DealError) return json({ error: err.message, code: err.code, field: err.field }, err.status);
  console.error(`[admin/affiliate] ${err?.message || err}`);
  return json({ error: "Không ghi / đọc được Turso – thử lại sau ít phút.", code: "unavailable" }, 503);
}

async function readBody(request) {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new DealError("Dữ liệu quá lớn", { code: "too_large", status: 413 });
  try {
    const body = JSON.parse(text || "{}");
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("not object");
    return body;
  } catch {
    throw new DealError("JSON không hợp lệ", { code: "bad_json" });
  }
}

/** Kiem tra chung: Origin / CSRF (ghi) hoac header (doc) + phien admin + Turso. null = hop le. */
async function gate(request, write) {
  const denied = write ? guardMutation(request) : guardRead(request);
  if (denied) return denied;
  const notAdmin = await requireAdmin(request);
  if (notAdmin) return notAdmin;
  if (!affiliateConfigured()) return json({ error: "Chưa cấu hình Turso (TURSO_DATABASE_URL / TURSO_AUTH_TOKEN)", code: "not_configured" }, 503);
  return null;
}

export async function GET(request) {
  const blocked = await gate(request, false);
  if (blocked) return blocked;
  try {
    const { deals, settings } = await listAllDeals();
    // Chan doan cau hinh AI (chi admin): co key / endpoint / chuoi model / van de - KHONG chua key
    const ai = aiDiagnostics(process.env.AFFILIATE_AI_MODEL);
    return json({ deals, settings, categories: CATEGORIES, vipModes: VIP_MODES, hosts: allowedHosts(), limits: LIMITS, ai: ai.configured, aiStatus: ai });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(request) {
  const blocked = await gate(request, true);
  if (blocked) return blocked;
  try {
    const deal = await createDeal(await readBody(request));
    return json({ deal }, 201);
  } catch (err) {
    return fail(err);
  }
}

export async function PATCH(request) {
  const blocked = await gate(request, true);
  if (blocked) return blocked;
  try {
    const body = await readBody(request);
    if (body.settings !== undefined) {
      if (!body.settings || typeof body.settings !== "object") throw new DealError("Cấu hình không hợp lệ", { field: "settings" });
      return json({ settings: await saveSettings(body.settings) });
    }
    const { id, ...patch } = body;
    return json({ deal: await updateDeal(id, patch) });
  } catch (err) {
    return fail(err);
  }
}

export async function DELETE(request) {
  const blocked = await gate(request, true);
  if (blocked) return blocked;
  try {
    const body = await readBody(request);
    const r = await deleteDeal(body.id);
    if (!r.deleted) return json({ error: "Không tìm thấy deal", code: "not_found" }, 404);
    return json({ success: true });
  } catch (err) {
    return fail(err);
  }
}
