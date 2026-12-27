// Monetization buoc 3, 4, 6, 7: CTA waitlist Tarot / Ngay tot / Gia vang, nut Ung ho dung CHINH QR /quyen-gop,
// Rap phim khong kiem tien + trang thai tai nguon ro rang.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DONATE_MEMO, vietQrUrl } from "../lib/vietqr.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const BANK = { configured: true, bankId: "BIDV", bankName: "BIDV", accountNo: "123456789", accountName: "NGUYEN VAN A" };

test("vietQrUrl: QR VietQR giong /quyen-gop, chua cau hinh -> rong", () => {
  const u = new URL(vietQrUrl(BANK));
  assert.equal(u.hostname, "img.vietqr.io");
  assert.equal(u.pathname, "/image/BIDV-123456789-compact2.png");
  assert.equal(u.searchParams.get("addInfo"), DONATE_MEMO);
  assert.equal(u.searchParams.get("accountName"), "NGUYEN VAN A");
  assert.equal(u.searchParams.get("amount"), null);
  assert.equal(new URL(vietQrUrl(BANK, 50_000)).searchParams.get("amount"), "50000");
  assert.equal(new URL(vietQrUrl(BANK, 999_999_999)).searchParams.get("amount"), null, "vuot tran -> khong dien");
  assert.equal(vietQrUrl({ configured: false }), "");
  assert.equal(vietQrUrl(null), "");
});

test("nut Ung ho + trang /quyen-gop dung chung lib/vietqr; so tai khoan KHONG nam trong ma nguon", () => {
  assert.match(read("app/quyen-gop/_ui/DonateView.js"), /from "@\/lib\/vietqr"/);
  const cta = read("app/_components/DonateCta.js");
  assert.match(cta, /from "@\/lib\/vietqr"/);
  assert.match(cta, /api\("\/api\/donate"\)/);
  assert.match(cta, /if \(!bank\?\.configured\) return null/, "chua cau hinh -> an han");
  assert.match(cta, /track\("cta", "donate"\)/);
  const route = read("app/api/donate/route.js");
  assert.match(route, /publicDonation\(\)/);
  assert.doesNotMatch(route, /\d{8,}/, "khong hard-code so tai khoan");
});

test("CTA kiem tien an trong ban app cua hang / app Tarot", () => {
  for (const f of ["app/_components/WaitlistCta.js", "app/_components/DonateCta.js"]) {
    const s = read(f);
    assert.match(s, /data-store-hide=""/, f);
    assert.match(s, /data-ch-hide="tarot"/, f);
  }
});

test("buoc 3: Tarot + Ngay tot co waitlist bao cao chuyen sau kem mien tru 'tham khao', khong hua ket qua", () => {
  for (const [f, src] of [["app/_apps/TarotReader.js", "tarot-report"], ["app/_apps/NgayTot.js", "ngaytot-report"]]) {
    const s = read(f);
    assert.match(s, new RegExp(`source="${src}" title="Báo cáo chuyên sâu cá nhân hóa"`), f);
    assert.match(s, /disclaimer="[^"]*tham khảo[^"]*không cam kết/, f);
    assert.doesNotMatch(s, /chắc chắn (thành công|đúng)|cam kết hiệu quả|đảm bảo kết quả/i, f);
    assert.match(s, /<DonateCta from=/, f);
  }
});

test("buoc 4: canh bao gia vang chi thu dang ky, ghi nguon + gio gia", () => {
  const s = read("app/_apps/TienIch.js");
  assert.match(s, /source="gold-alert" icon="bell"/);
  assert.match(s, /chưa gửi email tự động/);
  assert.match(s, /updatedAt\(at\)/);
  assert.match(s, /nguồn <b/);
  assert.match(s, /<DonateCta from="giavang" \/>/);
});

test("buoc 7: Rap phim KHONG co waitlist / ung ho / quang cao, co trang thai tai nguon", () => {
  const s = read("app/_apps/Cinema.js");
  assert.doesNotMatch(s, /WaitlistCta|DonateCta|AdSlot|quyen-gop/);
  assert.match(s, /data-testid="tv-source-status"/);
  assert.match(s, /không phải lỗi/);
});
