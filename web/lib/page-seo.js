// Tieu de + mo ta (SEO) cua cac trang chinh - NGUON DUY NHAT cho metadata server (page.js) VA Desktop (client dong bo
// tieu de / mo ta khi mo cua so ung dung). Truoc day Desktop tu ghi de bang ten ung dung ("Giá vàng hôm nay - ...")
// -> tieu de luc trinh duyet / Google render JS khac tieu de HTML server. Ham thuan, an toan phia client.
//
// Quy tac (kiem trong tests/page-seo.test.mjs): tieu de day du (kem " · Website của Trọng Đại") <= 60 ky tu,
// mo ta 120-160 ky tu, khong trung nhau, dung y dinh tim kiem tieng Viet that; khong nhoi tu khoa, khong hua sai.
// /gia-vang, /ty-gia: chuoi goc o lib/tools/registry.ts (test bat buoc trung khop).
import { HOME_TITLE, SITE_DESCRIPTION, SITE_NAME } from "./seo";

/** @type {Record<string, { title: string, description: string }>} title: KHONG gom ten site (tru "/"). */
export const PAGE_SEO = Object.freeze({
  "/": { title: HOME_TITLE, description: SITE_DESCRIPTION },
  "/gia-vang": {
    title: "Giá vàng hôm nay: SJC, nhẫn 9999",
    description: "Giá vàng hôm nay: vàng miếng SJC, nhẫn trơn 9999 và vàng nữ trang PNJ (mua vào, bán ra, chênh lệch), giá vàng thế giới quy đổi và máy tính tiền vàng.",
  },
  "/ty-gia": {
    title: "Tỷ giá USD và ngoại tệ hôm nay",
    description: "Tỷ giá ngoại tệ hôm nay so với VND: USD, EUR, JPY, CNY, KRW, AUD và hơn 10 đồng tiền khác, kèm máy đổi tiền hai chiều. Miễn phí, xem ngay, không cần cài đặt.",
  },
  "/ai-viet": {
    title: "AI viết caption, tóm tắt, dịch",
    description: "AI viết tiếng Việt miễn phí: caption Facebook, TikTok, Shopee; tóm tắt văn bản dài; dịch 11 ngôn ngữ; viết lại, sửa chính tả. Có giới hạn lượt mỗi ngày.",
  },
  "/tarot": {
    title: "Bói bài Tarot online miễn phí",
    description: "Bói bài Tarot online miễn phí với bộ 78 lá Rider–Waite: 1 lá, Có / Không, tình yêu, sự nghiệp, Celtic Cross. Giải nghĩa lá xuôi, lá ngược và lá bài hôm nay.",
  },
  "/ngay-tot": {
    title: "Xem ngày tốt, giờ hoàng đạo",
    description: "Xem ngày tốt xấu theo lịch vạn sự: Hoàng đạo / Hắc đạo, trực, sao, giờ hoàng đạo. Gợi ý ngày cưới hỏi, khai trương, chuyển nhà, động thổ, lọc theo tuổi.",
  },
  "/que-sang": {
    title: "Quẻ sáng: Tarot và ngày tốt mỗi sáng",
    description: "Mỗi sáng một lá Tarot kèm thông điệp, lời khuyên và tóm tắt ngày tốt – xấu, giờ hoàng đạo theo lịch vạn sự. Miễn phí, có thể bật nhắc lúc 7:00 sáng.",
  },
  "/tu-vi": {
    title: "Tử vi · Lịch âm hôm nay",
    description: "Xem tử vi miễn phí theo ngày sinh: mệnh nạp âm, con giáp, tam hợp – tứ hành xung, cung phi, màu hợp mệnh. Kèm lịch âm, giờ hoàng đạo và tuổi xung hôm nay.",
  },
  "/ghi-chu": {
    title: "Ghi chú & Việc cần làm online",
    description: "Ghi chú và việc cần làm miễn phí: đặt hạn, mức ưu tiên, ghim, tìm kiếm, tách gạch đầu dòng thành việc, dùng với Pomodoro. Lưu trên máy, không cần tài khoản.",
  },
  "/an-danh": {
    title: "Xem story ẩn danh, tải video TikTok",
    description: "Tiện ích Diejj134 cho Chrome, Cốc Cốc, Edge: xem story Instagram, Facebook, TikTok không báo “đã xem”, tải video TikTok không logo. Miễn phí, có hướng dẫn cài.",
  },
  "/gioi-thieu": {
    title: "Giới thiệu website và các tiện ích",
    description: "Website của Trọng Đại gom tiện ích miễn phí: tử vi, Tarot, xem ngày tốt, AI viết, ghi chú, giá vàng, tỷ giá, đổi đơn vị, rạp phim, trạm game. Không cần cài đặt.",
  },
  "/canh-bao": {
    title: "Cảnh báo giá vàng, tỷ giá Telegram",
    description: "Đặt cảnh báo giá vàng SJC, nhẫn 999.9, vàng thế giới, tỷ giá USD, EUR: bot Telegram nhắn khi giá chạm mức bạn đặt, kiểm tra mỗi 10 phút. 1 cảnh báo miễn phí.",
  },
  "/nhan-tin": {
    title: "Bản tin sáng giá vàng, tỷ giá",
    description: "Bản tin sáng miễn phí qua Telegram: giá vàng SJC, tỷ giá USD/VND và lãi suất tiết kiệm cao nhất. Tối đa 1 tin mỗi ngày, không quảng cáo, huỷ bất cứ lúc nào.",
  },
});

/** Tieu de day du nhu tren tab trinh duyet (template app/layout.js: "%s · Website của Trọng Đại"). */
export function fullTitle(path) {
  const s = PAGE_SEO[path];
  if (!s) return null;
  return path === "/" ? s.title : `${s.title} · ${SITE_NAME}`;
}

/** { title, desc } day du cho Desktop, hoac null neu trang khong nam trong danh sach. */
export function pageSeoFor(path) {
  const s = PAGE_SEO[path];
  return s ? { title: fullTitle(path), desc: s.description } : null;
}
