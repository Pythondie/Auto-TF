// Goi dich vu (dung chung client + server, KHONG chua secret).
// Gia / so ngay VIP do server quyet dinh (bien moi truong VIP_PRICE_VND / VIP_DAYS) va tra qua /api/me.
import { TABLES } from "./vault-schema";

/** Gioi han luu tru tren trinh duyet cua goi mien phi (khach / thanh vien chua VIP). */
export const FREE_LIMITS = { media_items: 50, browser_bookmarks: 30 };

/** Gioi han cua VIP = gioi han toi da cua kho (giong admin). */
export const VIP_LIMITS = { media_items: TABLES.media_items.limit, browser_bookmarks: TABLES.browser_bookmarks.limit };

export const FREE_PERKS = [
  "Điện thoại ảo trên trình duyệt (ghi chú, danh bạ, đồng hồ) – không cần tài khoản",
  "Dùng các ứng dụng khác: Rạp phim, Máy tính, Kho dữ liệu…",
  "Xem phim tối đa 720p",
  `Lưu tối đa ${FREE_LIMITS.media_items} phim / kênh và ${FREE_LIMITS.browser_bookmarks} bookmark – chỉ trên trình duyệt này (localStorage)`,
  "Vào phòng xem chung khi được mời (cần đăng nhập Telegram)",
  "Tarot & Kinh Dịch: mỗi loại 3 lượt luận giải bằng AI mỗi ngày",
  "Có banner giới thiệu VIP",
];

/**
 * Quyen loi VIP. Cloud Phone dung dau (tinh nang chu luc). phone = { daily, minutes } tu server (bien moi truong
 * INSTABOX_PHONE_VIP_DAILY / INSTABOX_PHONE_MAX_MINUTES) -> van ban khop cau hinh dang chay; thieu -> mo ta chung.
 */
export function vipPerks(phone) {
  const quota = phone?.daily && phone?.minutes ? ` – ${phone.daily} phiên / ngày, tối đa ${phone.minutes} phút / phiên` : "";
  return [
    `Cloud Phone: máy Android 14 thật trên đám mây, điều khiển ngay trong trình duyệt${quota}`,
    "Đồng bộ dữ liệu Cloud (Turso) tự động – dùng lại trên mọi thiết bị",
    "Mở khoá 1080p / 4K, Picture-in-Picture và phòng xem phim chung",
    "Trạm Game cổ điển: NES, SNES, GBA, Mega Drive…",
    "Tarot & Kinh Dịch: luận giải bằng AI không giới hạn",
    "Tự chỉnh màu kính & ánh sáng giao diện",
    `Lưu tới ${VIP_LIMITS.media_items.toLocaleString("vi-VN")} phim / kênh và ${VIP_LIMITS.browser_bookmarks} bookmark, không banner`,
  ];
}

/** Giu ten cu cho noi khac con dung (khong co han muc cu the). */
export const VIP_PERKS = vipPerks();
