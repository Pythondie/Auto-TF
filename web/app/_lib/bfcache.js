// Moc "auth epoch" cho bfcache (Back / Forward Cache):
// HTML trang khong con "no-store" -> trinh duyet giu nguyen trang (ca bo nho JS) khi roi di va khoi phuc tuc thi khi
// bam Quay lai. Sau khi DANG XUAT, trang cu duoc khoi phuc co the con hien du lieu tai khoan trong bo nho
// -> moi lan dang xuat tang epoch (localStorage, dung chung moi tab); trang khoi phuc thay epoch khac luc no mo -> tai lai.
const KEY = "tocvinhuni:auth.epoch";

function read() {
  try {
    return localStorage.getItem(KEY) || "";
  } catch {
    return "";
  }
}

let seen = typeof window === "undefined" ? "" : read();

/** Goi khi dang xuat: moi trang khac (dang nam trong bfcache) se tu tai lai khi duoc khoi phuc. */
export function bumpAuthEpoch() {
  seen = String(Date.now());
  try {
    localStorage.setItem(KEY, seen);
  } catch {
    /* che do rieng tu / bi chan: khong co gi de dong bo */
  }
}

/** Trang vua duoc khoi phuc tu bfcache ma da co dang xuat o noi khac -> tai lai (khong hien du lieu cu). */
export function watchBfcache() {
  const onShow = (e) => {
    if (e.persisted && read() !== seen) location.reload();
  };
  window.addEventListener("pageshow", onShow);
  return () => window.removeEventListener("pageshow", onShow);
}
