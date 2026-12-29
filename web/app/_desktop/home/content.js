// Noi dung trang chu (Sanh) - TU VIET cho diejj, du lieu tien ich that (app/_apps/registry + lib/app-routes).
// Bo cuc theo nhip "trang ca nhan dien anh" (loader -> hero chu khong lo -> marquee -> chuong 01..05) nhung moi chu,
// moi lien ket la cua diejj. Khong so lieu tu bia: con so chi lay tu code (78 la, so kieu trai, luot AI Viet mien phi).

/** 3 nut hero (khong spam: 1 nut chinh + 2 nut vien). */
export const CTAS = [
  { app: "huyenhoc", tab: "quesang", label: "Xem Quẻ sáng", primary: true },
  { app: "tienich", tab: "vang", label: "Xem giá vàng" },
  { app: "aiwrite", label: "Dùng AI Viết" },
];

/** Dong chu chay duoi ten (hero) - doi lan luot. */
export const TICKER = ["Quẻ sáng mỗi ngày", "Giá vàng có nguồn", "Ngày tốt · Tarot", "AI viết tiếng Việt"];

/** Marquee 2 hang: hang dac (tien ich) + hang vien (cam ket that cua site). */
export const MARQUEE = [
  ["Quẻ sáng", "Giá vàng", "Ngày tốt", "Tarot", "AI Viết", "Ghi chú", "Tỷ giá", "Rạp phim"],
  ["Miễn phí", "Không cần cài", "Không bắt buộc tài khoản", "Ghi rõ nguồn", "Lưu trên máy bạn"],
];

/** 4 tien ich chinh - the xep chong (chuong 04). Toi da 4 the (Task 52: khong them nut thua). */
export const TOP = [
  { app: "huyenhoc", tab: "quesang", label: "Quẻ sáng", kicker: "Huyền học · mới mỗi 7:00", note: "Lá Tarot và tóm tắt ngày tốt – xấu mỗi sáng", tags: ["Lá bài hôm nay", "Giờ hoàng đạo", "Nhắc 7:00"], cta: "Xem Quẻ sáng hôm nay", art: "card" },
  { app: "tienich", tab: "vang", label: "Giá vàng", kicker: "Tài chính · ghi rõ nguồn", note: "SJC, nhẫn trơn, vàng thế giới – ghi rõ nguồn và giờ", tags: ["SJC", "Nhẫn trơn", "Thế giới quy đổi"], cta: "Xem giá vàng", art: "gold" },
  { app: "huyenhoc", tab: "ngaytot", label: "Ngày tốt", kicker: "Lịch vạn sự · để tham khảo", note: "Lịch vạn sự, giờ hoàng đạo, chọn ngày theo việc", tags: ["Cưới hỏi", "Khai trương", "Chuyển nhà"], cta: "Chọn ngày tốt", art: "day" },
  { app: "huyenhoc", tab: "tarot", label: "Bói bài Tarot", kicker: "78 lá Rider–Waite", note: "Rút bài 78 lá, giải nghĩa từng lá, lá bài hôm nay", tags: ["Xuôi – ngược", "Celtic Cross", "Lá hôm nay"], cta: "Rút bài Tarot", art: "deck" },
];

/** Bo tien ich (chuong 02, luoi 2x2). store:false -> an trong ban cua hang (lib/store-channel). */
export const GROUPS = [
  {
    title: "Huyền học", text: "Xem sâu hơn một quẻ buổi sáng.",
    items: [
      { app: "huyenhoc", tab: "tuvi", label: "Tử vi" }, { app: "huyenhoc", tab: "kinhdich", label: "Kinh Dịch" },
      { app: "huyenhoc", tab: "hoptuoi", label: "Hợp tuổi" }, { app: "huyenhoc", tab: "giaimong", label: "Giải mộng" },
      { app: "huyenhoc", tab: "phongthuy", label: "Phong thủy" }, { app: "huyenhoc", tab: "nhatky", label: "Nhật ký quẻ" },
    ],
  },
  {
    title: "Tiền & số", text: "Số liệu nào cũng kèm nguồn và giờ.",
    items: [
      { app: "tienich", tab: "vang", label: "Giá vàng" }, { app: "tienich", tab: "tygia", label: "Tỷ giá" },
      { app: "tienich", tab: "donvi", label: "Đổi đơn vị" }, { href: "/lai-suat", label: "Lãi suất" },
      { href: "/canh-bao", label: "Cảnh báo giá", store: false },
    ],
  },
  {
    title: "Viết & nhớ", text: "Viết nhanh, ghi lại, làm cho xong.",
    items: [
      { app: "aiwrite", label: "AI Viết", store: false }, { app: "notes", label: "Ghi chú" },
      { app: "notes", tab: "todo", label: "Việc cần làm" }, { app: "pomodoro", label: "Pomodoro" },
      { app: "calculator", label: "Máy tính" },
    ],
  },
  {
    title: "Giải trí", text: "Nghỉ tay một chút giữa ngày.", store: false,
    items: [
      { app: "cinema", label: "Rạp phim", store: false }, { href: "/arcade", label: "Trạm Game", store: false },
      { app: "social", label: "TikTok · IG", store: false }, { app: "chatai", label: "Chat AI", store: false },
    ],
  },
];

/** Hinh vien bien dang cua 5 khung gio chuong "Một ngày" (lib/home-shapes) - cung thu tu voi HomeStory. */
export const SHAPES = ["circle", "hexagon", "page", "square", "crescent"];

/** Menu toan man hinh: 5 tien ich chinh (chu khong lo) + chuong + them. */
export const MENU_MAIN = [
  { app: "huyenhoc", tab: "quesang", label: "Quẻ sáng" },
  { app: "tienich", tab: "vang", label: "Giá vàng" },
  { app: "huyenhoc", tab: "ngaytot", label: "Ngày tốt" },
  { app: "huyenhoc", tab: "tarot", label: "Tarot" },
  { app: "aiwrite", label: "AI Viết", store: false },
];
export const MENU_CHAPTERS = [
  { href: "#loi-sam", label: "Lời sấm" },
  { href: "#bo-tien-ich", label: "Bộ tiện ích" },
  { href: "#mot-ngay", label: "Một ngày" },
  { href: "#tien-ich", label: "Dùng ngay" },
  { href: "#bat-dau", label: "Bắt đầu" },
];
export const MENU_MORE = [
  { app: "notes", label: "Ghi chú" },
  { app: "tienich", tab: "tygia", label: "Tỷ giá" },
  { app: "huyenhoc", tab: "tuvi", label: "Tử vi" },
  { app: "cinema", label: "Rạp phim", store: false },
  { href: "/arcade", label: "Trạm Game", store: false },
];
export const MENU_INFO = [
  { href: "/gioi-thieu", label: "Giới thiệu" },
  { href: "/ho-tro", label: "Hỗ trợ" },
  { href: "/quyen-gop", label: "Quyên góp", store: false },
  { href: "/tai-khoan", label: "Tài khoản", store: false },
];

export const FOOTER = [
  { href: "/gioi-thieu", label: "Giới thiệu" },
  { href: "/gia-vang", label: "Giá vàng" },
  { href: "/ty-gia", label: "Tỷ giá" },
  { href: "/quyen-gop", label: "Quyên góp" },
  { href: "/dieu-khoan", label: "Điều khoản" },
  { href: "/chinh-sach-bao-mat", label: "Chính sách quyền riêng tư" },
  { href: "/ho-tro", label: "Hỗ trợ" },
];

export const GUIDE_LINKS = [
  { href: "/que-sang", label: "Quẻ sáng" },
  { href: "/ngay-tot", label: "Ngày tốt" },
  { href: "/tarot", label: "Tarot" },
  { href: "/ai-viet", label: "AI Viết" },
  { href: "/ghi-chu", label: "Ghi chú" },
  { href: "/gia-vang", label: "Giá vàng" },
  { href: "/cinema", label: "Rạp phim" },
];

/** Vi tri vat the trung tam (Nguyet thuc) theo tung chuong: x/y (vw/vh tu tam man hinh), scale, xoay vanh, do ro. */
export const ECLIPSE = {
  hero: { x: 0, y: -15, s: 1, r: 0, o: 1 },
  intro: { x: 26, y: -6, s: 0.7, r: 16, o: 0.85 },
  groups: { x: -28, y: 16, s: 0.5, r: -12, o: 0.5 },
  day: { x: 0, y: -2, s: 1.25, r: 4, o: 0.18 },
  stack: { x: 30, y: -24, s: 0.42, r: 28, o: 0.45 },
  final: { x: 24, y: -8, s: 0.95, r: -8, o: 0.6 },
};
/** Dien thoai: man hep -> lech ngang it hon, dua len / xuong nhieu hon (khong de vat the nam duoi chu). */
export const ECLIPSE_MOBILE = {
  hero: { x: 0, y: -14, s: 1, r: 0, o: 1 },
  intro: { x: 22, y: -26, s: 0.62, r: 16, o: 0.8 },
  groups: { x: -24, y: 30, s: 0.5, r: -12, o: 0.45 },
  day: { x: 0, y: -16, s: 1.15, r: 4, o: 0.16 },
  stack: { x: 26, y: -30, s: 0.42, r: 28, o: 0.4 },
  final: { x: 20, y: -24, s: 0.75, r: -8, o: 0.38 },
};
