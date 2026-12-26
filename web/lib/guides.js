// Trang huong dan tinh cho tung tien ich chinh (SEO): duong dan, ten, deep link mo ung dung tren Sanh.
// Ham thuan, dung chung cho trang /que-sang /ngay-tot /ai-viet /ghi-chu, sitemap, lien ket noi bo va Sanh.
// Deep link giu NGUYEN dinh dang cu (/?app=<id>&tab=<tab>) -> link cu / loi tat PWA khong vo.

/** @typedef {{ path: string, name: string, short: string, app: string, tab?: string }} Guide */

/** @type {Guide[]} */
export const GUIDES = [
  { path: "/que-sang", name: "Quẻ sáng", short: "Lá Tarot và tóm tắt ngày tốt – xấu mỗi sáng", app: "huyenhoc", tab: "quesang" },
  { path: "/ngay-tot", name: "Xem ngày tốt", short: "Lịch vạn sự, giờ hoàng đạo, chọn ngày theo việc", app: "huyenhoc", tab: "ngaytot" },
  { path: "/ai-viet", name: "AI Viết", short: "Viết caption, tóm tắt, dịch, sửa câu chữ", app: "aiwrite" },
  { path: "/ghi-chu", name: "Ghi chú & Việc cần làm", short: "Ghi chú, danh sách việc, hạn và mức ưu tiên", app: "notes" },
];

/** Trang tien ich da co san (khong phai trang huong dan moi) - dung cho khoi "Tiện ích liên quan". */
export const TOOL_LINKS = [
  { path: "/gia-vang", name: "Giá vàng hôm nay", short: "Giá mua – bán SJC, nhẫn trơn, vàng thế giới" },
  { path: "/ty-gia", name: "Tỷ giá ngoại tệ", short: "USD, EUR, JPY… và quy đổi sang VND" },
  { path: "/tu-vi", name: "Tử vi · Lịch âm", short: "Mệnh, con giáp, lịch âm hôm nay" },
  { path: "/tarot", name: "Bói bài Tarot", short: "Rút bài 78 lá, giải nghĩa từng lá, lá bài hôm nay" },
  { path: "/cinema", name: "Rạp phim", short: "Tra cứu phim, phát link do bạn dán" },
  { path: "/an-danh", name: "Xem story ẩn danh", short: "Tiện ích trình duyệt: story Instagram, Facebook, TikTok không báo “đã xem”, tải video TikTok" },
  { path: "/nhan-tin", name: "Bản tin sáng", short: "Nhận tóm tắt mỗi sáng qua Telegram hoặc email" },
  { path: "/canh-bao", name: "Cảnh báo giá", short: "Telegram báo khi giá vàng, tỷ giá chạm mức bạn đặt" },
];

/** Deep link mo ung dung tren Sanh (giu dinh dang cu). */
export const appHref = ({ app, tab }) => `/?app=${app}${tab ? `&tab=${tab}` : ""}`;

export const guideByPath = (path) => GUIDES.find((g) => g.path === path) || null;

/** Lien ket lien quan cho 1 trang: theo danh sach duong dan (giu thu tu), bo trang hien tai + duong dan khong ton tai. */
export function relatedLinks(paths, current) {
  const all = [...GUIDES, ...TOOL_LINKS];
  return paths.filter((p) => p !== current).map((p) => all.find((x) => x.path === p)).filter(Boolean);
}

