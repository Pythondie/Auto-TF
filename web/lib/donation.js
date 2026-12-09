// Quyen gop (ung ho tu nguyen) bang chuyen khoan ngan hang - CHI chay phia server.
// Khong con goi tra phi: so tien tuy tam, KHONG mo khoa / doi lay quyen loi nao, khong luu giao dich.
// Bien moi truong (giu ten cu): BANK_ID (mac dinh BIDV), BANK_ACCOUNT_NO, BANK_ACCOUNT_NAME, BANK_NAME (tuy chon).
import "server-only";

const BANK_NAMES = { BIDV: "BIDV", 970418: "BIDV" };

// Ten chu tai khoan: VietQR / ngan hang dung chu IN HOA khong dau
const asciiUpper = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "D")
  .replace(/[^A-Za-z0-9 ]/g, " ").replace(/\s+/g, " ").trim().toUpperCase();

/** Cau hinh nhan quyen gop. Thieu so tai khoan / ten -> configured = false (trang an QR, chi hien loi cam on). */
export function donationConfig() {
  const bankId = String(process.env.BANK_ID || "BIDV").replace(/[^A-Za-z0-9]/g, "") || "BIDV";
  const accountNo = String(process.env.BANK_ACCOUNT_NO || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 32);
  const accountName = asciiUpper(process.env.BANK_ACCOUNT_NAME).slice(0, 60);
  return {
    configured: Boolean(accountNo && accountName),
    bankId,
    bankName: String(process.env.BANK_NAME || BANK_NAMES[bankId.toUpperCase()] || bankId).slice(0, 40),
    accountNo,
    accountName,
  };
}

/** Thong tin hien tren trang /quyen-gop (so tai khoan cong khai de nguoi ung ho chuyen khoan). */
export function publicDonation() {
  const c = donationConfig();
  return c.configured ? c : { configured: false };
}
