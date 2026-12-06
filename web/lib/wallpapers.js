// Bo anh nen toi gian 4K (nguon: wallpaperaccess.com/4k-minimalist). Chi lay anh phong canh / truu tuong
// (bo cac anh fan-art nhan vat game / phim co ban quyen ro rang). Anh di qua bo toi uu anh cua Next tren Vercel
// (/_next/image) -> thu nho dung kich thuoc man hinh + WebP, cung nguon (khong vuong CSP / CORP).
export const WALLPAPERS = Object.freeze([
  { id: "toi-gian", label: "Tối giản", src: "https://wallpaperaccess.com/full/99791.jpg" },
  { id: "nui-hoi-sinh", label: "Núi hồi sinh", src: "https://wallpaperaccess.com/full/99820.jpg" },
  { id: "leo-nui", label: "Leo núi", src: "https://wallpaperaccess.com/full/99785.jpg" },
  { id: "hinh-hoc", label: "Hình học", src: "https://wallpaperaccess.com/full/99810.jpg" },
  { id: "nghe-si", label: "Tranh tối giản", src: "https://wallpaperaccess.com/full/99815.png" },
  { id: "mat-trang", label: "Mặt Trăng", src: "https://wallpaperaccess.com/full/178343.jpg" },
  { id: "rung", label: "Khu rừng", src: "https://wallpaperaccess.com/full/203513.png" },
  { id: "cao-rung", label: "Cáo trong rừng", src: "https://wallpaperaccess.com/full/203518.jpg" },
  { id: "hoang-hon", label: "Hoàng hôn", src: "https://wallpaperaccess.com/full/203524.jpg" },
  { id: "co-don", label: "Một mình", src: "https://wallpaperaccess.com/full/21635.jpg" },
  { id: "cay-le-loi", label: "Hàng cây lẻ loi", src: "https://wallpaperaccess.com/full/203540.jpg" },
  { id: "khoi-truu-tuong", label: "Khối trừu tượng", src: "https://wallpaperaccess.com/full/25580.jpg" },
  { id: "rung-chieu", label: "Rừng chiều", src: "https://wallpaperaccess.com/full/203564.jpg" },
  { id: "nui-rung", label: "Núi rừng lúc tà", src: "https://wallpaperaccess.com/full/203575.jpg" },
  { id: "dat-do", label: "Đồi đá đỏ", src: "https://wallpaperaccess.com/full/99825.jpg" },
  { id: "low-poly", label: "Low poly", src: "https://wallpaperaccess.com/full/99886.png" },
]);

const BY_ID = new Map(WALLPAPERS.map((w) => [w.id, w]));
export const wallpaperById = (id) => BY_ID.get(id) || null;

// Phai trung deviceSizes / imageSizes mac dinh cua Next (bo toi uu tu choi chieu rong khac)
const WIDTHS = [256, 384, 640, 750, 828, 1080, 1200, 1920, 2048, 3840];

/** URL anh da toi uu (cung nguon). `w` duoc lam tron len kich thuoc hop le gan nhat. */
export function wallpaperUrl(src, w, q = 75) {
  const width = WIDTHS.find((x) => x >= w) || WIDTHS[WIDTHS.length - 1];
  return `/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=${q}`;
}

/**
 * Chieu rong anh can de phu kin man hinh (object-fit: cover, anh ngang ~16:9). DPR toi da 2 -> man 4K van
 * nhan anh 3840 that, dien thoai DPR 3 khong tai anh qua khung.
 */
export function neededWidth(vw, vh, dpr = 1) {
  const d = Math.min(Math.max(dpr || 1, 1), 2);
  const w = Math.ceil(Math.max(vw, vh * (16 / 9)) * d);
  return Math.min(w, vw < 900 ? 2048 : 3840); // dien thoai doc: chi thay phan giua anh -> 2048 la du net
}

/** Chon anh cho che do "Ngau nhien": moi lan mo trang mot anh, tranh lap lai anh vua xem. */
export function pickRandom(prevId, rnd = Math.random) {
  const pool = WALLPAPERS.filter((w) => w.id !== prevId);
  return pool[Math.floor(rnd() * pool.length) % pool.length];
}
