// Goi dich vu (dung chung client + server, KHONG chua secret).
// Gia / so ngay VIP do server quyet dinh (bien moi truong VIP_PRICE_VND / VIP_DAYS) va tra qua /api/me.
import { TABLES } from "./vault-schema";

/** Gioi han luu tru tren trinh duyet cua goi mien phi (khach / thanh vien chua VIP). */
export const FREE_LIMITS = { media_items: 50, browser_bookmarks: 30 };

/** Gioi han cua VIP = gioi han toi da cua kho (giong admin). */
export const VIP_LIMITS = { media_items: TABLES.media_items.limit, browser_bookmarks: TABLES.browser_bookmarks.limit };

export const FREE_PERKS = [
  "Dùng mọi ứng dụng: Rạp phim, Short Feed, Trình duyệt ảo, Máy tính…",
  "Xem phim tối đa 720p",
  `Lưu tối đa ${FREE_LIMITS.media_items} phim / kênh và ${FREE_LIMITS.browser_bookmarks} bookmark – chỉ trên trình duyệt này (localStorage)`,
  "Vào phòng xem chung khi được mời (cần đăng nhập Telegram)",
  "Có banner giới thiệu VIP",
];

export const VIP_PERKS = [
  "Đồng bộ dữ liệu Cloud (Turso) tự động – dùng lại trên mọi thiết bị",
  "Mở khoá 1080p / 4K và Picture-in-Picture",
  "Tạo phòng xem phim chung (Watch Party) cho bạn bè",
  "Trạm Game cổ điển: NES, SNES, GBA, Mega Drive…",
  "Điện thoại ảo: mở máy Cloud Android 14 thật (InstaBox) khi máy rảnh",
  "Tự chỉnh màu kính & ánh sáng giao diện + theme “Hoàng kim”",
  `Lưu tới ${VIP_LIMITS.media_items.toLocaleString("vi-VN")} phim / kênh và ${VIP_LIMITS.browser_bookmarks} bookmark, không banner`,
];
