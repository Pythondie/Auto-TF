// Goi dich vu (dung chung client + server, KHONG chua secret).
// Gia / so ngay VIP do server quyet dinh (bien moi truong VIP_PRICE_VND / VIP_DAYS) va tra qua /api/me.
import { TABLES } from "./vault-schema";

/** Gioi han luu tru tren trinh duyet cua goi mien phi (khach / thanh vien chua VIP). */
export const FREE_LIMITS = { media_items: 50, browser_bookmarks: 30 };

/** Gioi han cua VIP = gioi han toi da cua kho (giong admin). */
export const VIP_LIMITS = { media_items: TABLES.media_items.limit, browser_bookmarks: TABLES.browser_bookmarks.limit };

export const FREE_PERKS = [
  "Dùng mọi ứng dụng: Rạp phim, Short Feed, Trình duyệt ảo, Máy tính…",
  `Lưu tối đa ${FREE_LIMITS.media_items} phim / kênh và ${FREE_LIMITS.browser_bookmarks} bookmark trên trình duyệt này`,
  "Dữ liệu chỉ nằm trong localStorage (mất khi xoá dữ liệu trình duyệt)",
  "Có banner giới thiệu VIP",
];

export const VIP_PERKS = [
  "Sao lưu & khôi phục dữ liệu lên Cloud (Turso) – dùng lại trên mọi thiết bị",
  `Lưu tới ${VIP_LIMITS.media_items.toLocaleString("vi-VN")} phim / kênh và ${VIP_LIMITS.browser_bookmarks} bookmark`,
  "Theme độc quyền “Hoàng kim” cho toàn bộ giao diện",
  "Không quảng cáo / banner giới thiệu",
];
