// VietQR dung chung cho /quyen-gop va nut "Ủng hộ" trong tien ich (Monetization buoc 6). Thuan, chay duoc tren trinh duyet.
// Anh QR tai thang tu img.vietqr.io (Quick Link, mien phi, khong can khoa) - khong qua may chu site, khong luu giao dich.
// So tai khoan KHONG nam trong ma nguon: doc tu bien moi truong BANK_* phia server (lib/donation.js).

export const DONATE_MEMO = "UNG HO TRONG DAI";
export const DONATE_MAX_AMOUNT = 50_000_000;

/** URL anh VietQR; amount <= 0 -> khong dien san (nguoi ung ho tu nhap trong app ngan hang). Thieu cau hinh -> "". */
export function vietQrUrl(bank, amount = 0, memo = DONATE_MEMO) {
  if (!bank?.configured || !bank.bankId || !bank.accountNo) return "";
  const url = new URL(`https://img.vietqr.io/image/${encodeURIComponent(bank.bankId)}-${encodeURIComponent(bank.accountNo)}-compact2.png`);
  const n = Math.floor(Number(amount) || 0);
  if (n > 0 && n <= DONATE_MAX_AMOUNT) url.searchParams.set("amount", String(n));
  url.searchParams.set("addInfo", memo);
  if (bank.accountName) url.searchParams.set("accountName", bank.accountName);
  return url.href;
}
