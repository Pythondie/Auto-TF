// GET /api/donate: thong tin nhan quyen gop CONG KHAI (dung du lieu dang hien tren /quyen-gop) cho nut "Ủng hộ" trong
// tien ich. Doc tu ENV BANK_* (lib/donation.js); chua cau hinh -> { configured: false } -> nut tu an. Khong ghi gi.
import { NextResponse } from "next/server";
import { publicDonation } from "@/lib/donation";

export const dynamic = "force-dynamic";

export function GET() {
  const b = publicDonation();
  const body = b.configured
    ? { configured: true, bankId: b.bankId, bankName: b.bankName, accountNo: b.accountNo, accountName: b.accountName }
    : { configured: false };
  return NextResponse.json(body, { headers: { "Cache-Control": "public, max-age=300, s-maxage=3600" } });
}
