// Tieu de / mo ta rieng cho deep link mo ung dung tren Sanh (/?app=<id>[&tab=<tab>]).
// Truoc day moi /?app=... deu mang tieu de trang chu -> trung tieu de (DUPTITLE) va xem truoc khi chia se
// khong noi gi ve ung dung. Ham thuan, an toan phia may chu (khong import registry "use client").
// Canonical van la "/" (noi dung that la Sanh + cua so ung dung; trang huong dan /que-sang... la trang rieng).

/** @typedef {{ name: string, desc: string, tabs?: Record<string, { name: string, desc: string }> }} AppMeta */

/** @type {Record<string, AppMeta>} */
const APPS = {
  huyenhoc: {
    name: "Tử vi · Tarot · Kinh Dịch",
    desc: "Xem tử vi, rút bài Tarot, gieo quẻ Kinh Dịch, xem ngày tốt, hợp tuổi và giải mộng – miễn phí, chỉ mang tính tham khảo.",
    tabs: {
      quesang: { name: "Quẻ sáng", desc: "Mỗi sáng một lá Tarot kèm tóm tắt ngày tốt – xấu và giờ hoàng đạo. Chỉ mang tính tham khảo." },
      nhatky: { name: "Nhật ký xem bói", desc: "Xem lại các lần rút Tarot, gieo quẻ, giải mộng, hợp tuổi, xem ngày – lưu trên máy, có ghi chú và đánh dấu sao." },
      ngaytot: { name: "Xem ngày tốt", desc: "Lịch vạn sự, giờ hoàng đạo và chọn ngày theo việc cần làm. Chỉ mang tính tham khảo." },
      tuvi: { name: "Tử vi", desc: "Xem tử vi theo ngày sinh: mệnh, con giáp và luận giải. Chỉ mang tính tham khảo." },
      tarot: { name: "Tarot", desc: "Rút bài Tarot online và đọc ý nghĩa từng lá. Chỉ mang tính tham khảo." },
      kinhdich: { name: "Kinh Dịch", desc: "Gieo quẻ Kinh Dịch và xem lời giải quẻ. Chỉ mang tính tham khảo." },
      hoptuoi: { name: "Hợp tuổi", desc: "Xem hợp tuổi đôi lứa theo năm sinh. Chỉ mang tính tham khảo." },
      giaimong: { name: "Giải mộng", desc: "Kể lại giấc mơ để AI gợi ý ý nghĩa. Chỉ mang tính tham khảo." },
    },
  },
  aiwrite: { name: "AI Viết", desc: "Viết caption, tóm tắt, dịch và sửa câu chữ bằng AI – miễn phí, ngay trên trình duyệt." },
  chatai: { name: "Chat AI", desc: "Trò chuyện nhiều lượt với AI miễn phí, chọn model AI mình thích; cuộc trò chuyện chỉ lưu trên máy bạn, máy chủ không lưu." },
  social: { name: "TikTok · Instagram", desc: "Xem hồ sơ, video, Reels của tài khoản TikTok / Instagram công khai; số liệu và bình luận của một bài; tìm video TikTok theo từ khóa – miễn phí." },
  notes: { name: "Ghi chú & Việc cần làm", desc: "Ghi chú, danh sách việc cần làm với hạn và mức ưu tiên, lưu ngay trên máy của bạn." },
  tienich: {
    name: "Giá vàng · Tỷ giá · Đổi đơn vị",
    desc: "Giá vàng, tỷ giá ngoại tệ và đổi đơn vị trong một chỗ, kèm giờ cập nhật và nguồn dữ liệu.",
    tabs: {
      vang: { name: "Giá vàng hôm nay", desc: "Giá mua – bán vàng SJC, nhẫn trơn và vàng thế giới, kèm giờ cập nhật và nguồn dữ liệu." },
      tygia: { name: "Tỷ giá ngoại tệ", desc: "Tỷ giá USD, EUR, JPY… so với VND, kèm giờ cập nhật và nguồn dữ liệu." },
      donvi: { name: "Đổi đơn vị", desc: "Đổi nhanh đơn vị độ dài, khối lượng, nhiệt độ và nhiều đơn vị khác." },
    },
  },
  pomodoro: { name: "Pomodoro", desc: "Đồng hồ Pomodoro giúp tập trung: 25 phút làm việc, 5 phút nghỉ." },
  calculator: { name: "Máy tính", desc: "Máy tính nhanh ngay trên trình duyệt, có đổi hệ cơ số HEX / BIN / DEC." },
  cinema: { name: "Rạp phim", desc: "Tra cứu thông tin phim, kênh truyền hình và phát liên kết video do bạn dán." },
  phone: { name: "Điện thoại ảo", desc: "Điện thoại Android trên mây, mở ngay trên trình duyệt." },
  deals: { name: "Góc Deal", desc: "Góc Deal: gợi ý sản phẩm đang khuyến mãi trên các sàn mua sắm (liên kết tiếp thị)." },
  vault: { name: "Kho dữ liệu", desc: "Kho dữ liệu: đồng bộ, sao lưu, xuất và nhập JSON dữ liệu đã lưu của bạn." },
  system: { name: "Hệ thống", desc: "Trạng thái các dịch vụ của website, cài đặt ứng dụng (PWA) và bộ nhớ trên máy." },
  automation: { name: "Automation Control", desc: "Bảng điều khiển GitHub Actions của website: deploy, CI, bảo trì và lịch chạy." },
};

const one = (v) => (Array.isArray(v) ? v[0] : v);

/**
 * Meta cho deep link: { name, desc } hoac null (khong co / app la -> dung meta trang chu).
 * @param {Record<string, string | string[] | undefined> | undefined} searchParams
 */
export function appMeta(searchParams) {
  const id = one(searchParams?.app);
  if (typeof id !== "string" || !Object.hasOwn(APPS, id)) return null;
  const app = APPS[id];
  const tab = one(searchParams?.tab);
  if (typeof tab === "string" && app.tabs && Object.hasOwn(app.tabs, tab)) return app.tabs[tab];
  return { name: app.name, desc: app.desc };
}

export const APP_META_IDS = Object.keys(APPS);
