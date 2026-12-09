// Nguon LICH SU cong khai cho backfill (spec v5 Phase 2.5) - CHI nguon dang dung, khao sat tu may chu nuoc ngoai
// (docs/data/samples/history, workflow data-probe target=history):
//   - Vietcombank  GET https://www.vietcombank.com.vn/api/exchangerates?date=YYYY-MM-DD
//       { Date, UpdatedDate: "2026-12-08T23:00:00+07:00", Data: [{ currencyCode, currencyName, cash, transfer, sell }] }
//       -> 20 ma, ty gia cuoi ngay. Cung nguon / cung y nghia voi XML dang dung (mua TM / mua CK / ban).
//   - PNJ  GET https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price-history?date=YYYYMMDD
//       { locations: [{ name, gold_type: [{ name, data: [{ gia_mua, gia_ban, updated_at }] }] }] }
//       -> nghin dong / luong, nhieu lan cap nhat trong ngay -> lay lan CUOI ngay (dung quy tac 1 diem / ngay).
// Khong co lich su cong khai (KHONG backfill, tich luy tu ngay chay cron): vang the gioi (gold-api.com), TWD/LAK/KHR
// (open.er-api ban mien phi khong co lich su), lai suat (VietinBank / Agribank chi cong bo bang hien hanh).
// KHONG bia / noi suy: ngay nao nguon khong tra -> bo qua ngay do.
import { FX_NAMES, vcbNumber } from "./fx";
import { PNJ_PICK, vnDateTime } from "./gold";
import type { FxItem, GoldItem, Snapshot } from "../types";

export const HISTORY_SOURCES = {
  vcb: { label: "Vietcombank", url: (day: string) => `https://www.vietcombank.com.vn/api/exchangerates?date=${day}` },
  pnj: { label: "PNJ", url: (day: string) => `https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price-history?date=${day.replace(/-/g, "")}` },
} as const;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Vietcombank 1 ngay -> snapshot fx (fetchedAt = UpdatedDate cua nguon) hoac null khi ngay do khong co du lieu. */
export function parseVcbHistory(json: unknown): Snapshot<FxItem[]> | null {
  if (!isObj(json) || !Array.isArray(json.Data)) return null;
  const at = Date.parse(String(json.UpdatedDate ?? json.Date ?? ""));
  if (!Number.isFinite(at)) return null;
  const updatedAt = new Date(at).toISOString();
  const data: FxItem[] = [];
  for (const r of json.Data) {
    if (!isObj(r)) continue;
    const code = String(r.currencyCode ?? "").trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code)) continue;
    const buy = vcbNumber(typeof r.cash === "string" ? r.cash : undefined);
    const transfer = vcbNumber(typeof r.transfer === "string" ? r.transfer : undefined);
    const sell = vcbNumber(typeof r.sell === "string" ? r.sell : undefined);
    if (!buy && !transfer && !sell) continue;
    data.push({ code, name: FX_NAMES[code] ?? String(r.currencyName ?? code).trim(), buy, transfer, sell, mid: null, source: HISTORY_SOURCES.vcb.label, updatedAt });
  }
  return data.length ? { data, fetchedAt: updatedAt, sources: [HISTORY_SOURCES.vcb.label] } : null;
}

const norm = (s: unknown) => String(s ?? "").normalize("NFC").trim().toLowerCase();

// Ten dong trong bang "Giá vàng nữ trang" cua lich su PNJ -> ma san pham cua API hien hanh (PNJ_PICK).
const PNJ_HISTORY_NAMES: Record<string, string> = {
  [norm("Nhẫn Trơn PNJ 999.9")]: "N24K",
  [norm("Vàng nữ trang 999.9")]: "24K",
  [norm("Vàng 916 (22K)")]: "22K",
  [norm("Vàng 750 (18K)")]: "75",
  [norm("Vàng 585 (14K)")]: "58.5",
  [norm("Vàng 416 (10K)")]: "41",
};

// Thu tu hien thi (Object.keys dua khoa dang so "41", "75" len dau -> liet ke tay).
const PNJ_ORDER = ["SJC", "N24K", "24K", "22K", "75", "58.5", "41"] as const;

/** "136.500" (nghin dong, dau cham phan nghin) -> 136500000 dong; rong / sai -> null. */
export function pnjHistoryPrice(v: unknown): number | null {
  const s = String(v ?? "").trim();
  if (!/^\d{1,3}(\.\d{3})*(,\d+)?$/.test(s)) return null;
  const n = Number(s.replace(/\./g, "").replace(",", ".")) * 1000;
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

/**
 * PNJ 1 ngay -> snapshot gold (ma / ten / don vi giong het adapter hien hanh) hoac null.
 * Moi dong lay ban cap nhat CUOI cung; fetchedAt = lan cap nhat muon nhat trong cac dong da chon.
 */
export function parsePnjHistory(json: unknown): Snapshot<GoldItem[]> | null {
  if (!isObj(json) || !Array.isArray(json.locations)) return null;
  const picked = new Map<string, { buy: number; sell: number; at: string }>();
  const take = (code: string, rows: unknown) => {
    if (!Array.isArray(rows)) return;
    for (const r of rows) {
      if (!isObj(r)) continue;
      const buy = pnjHistoryPrice(r.gia_mua);
      const sell = pnjHistoryPrice(r.gia_ban);
      const at = vnDateTime(r.updated_at, "");
      if (!buy || !sell || !at) continue;
      const cur = picked.get(code);
      if (!cur || at >= cur.at) picked.set(code, { buy, sell, at });
    }
  };
  for (const loc of json.locations) {
    if (!isObj(loc) || !Array.isArray(loc.gold_type)) continue;
    const where = norm(loc.name);
    for (const g of loc.gold_type) {
      if (!isObj(g)) continue;
      const name = norm(g.name);
      if (where === "tphcm" && name === "sjc") take("SJC", g.data);
      else if (where === norm("Giá vàng nữ trang") && PNJ_HISTORY_NAMES[name]) take(PNJ_HISTORY_NAMES[name], g.data);
    }
  }
  if (!picked.size) return null;
  const data: GoldItem[] = [];
  let latest = "";
  for (const code of PNJ_ORDER) {
    const p = picked.get(code);
    if (!p) continue;
    if (p.at > latest) latest = p.at;
    data.push({ id: `pnj:${code}`, brand: "PNJ", name: PNJ_PICK[code], buy: p.buy, sell: p.sell, unit: "VND/lượng", updatedAt: p.at });
  }
  return { data, fetchedAt: latest, sources: [HISTORY_SOURCES.pnj.label] };
}
