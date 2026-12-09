// Chieu du lieu cua trang programmatic (spec v5 Phase 3.2) - NGUON DUY NHAT cho danh sach loai vang / ngoai te /
// ngan hang / ky han. Moi muc gan voi 1 khoa du lieu THAT (item_key cua lib/data/snapshot.ts); trang chi duoc sinh khi
// du lieu that co muc do (lib/registry/programmatic.ts). Mo ta ngan o day la kien thuc chung on dinh (ham luong vang,
// to chuc phat hanh tien te, ten day du ngan hang) - KHONG chua con so thi truong (so lieu luon lay tu nguon).

export type GoldKind = "mieng" | "nhan" | "trangsuc" | "thegioi";

export interface GoldType {
  slug: string; // URL /gia-vang/<slug>
  item: string; // item_key (lib/data/snapshot.ts itemKey("gold"))
  id: string; // GoldItem.id
  name: string; // ten hien thi (H1, bang)
  short: string; // ten ngan trong cau
  kind: GoldKind;
  /** Ham luong vang (%), null voi vang the gioi (gia giao ngay 1 ounce vang nguyen chat). */
  purity: number | null;
  about: string;
}

export const GOLD_TYPES: readonly GoldType[] = [
  {
    slug: "vang-mieng-sjc", item: "pnj-sjc", id: "pnj:SJC", name: "Vàng miếng SJC", short: "vàng miếng SJC", kind: "mieng", purity: 99.99,
    about: "Vàng miếng SJC là thương hiệu vàng miếng quốc gia do Công ty Vàng bạc Đá quý Sài Gòn sản xuất, hàm lượng 999.9, đóng trong vỉ có số sê-ri. Bảng trên trang dùng giá vàng miếng SJC do PNJ niêm yết vì máy chủ của SJC chặn truy cập tự động từ nước ngoài.",
  },
  {
    slug: "nhan-tron-9999", item: "pnj-n24k", id: "pnj:N24K", name: "Nhẫn trơn 999.9", short: "nhẫn trơn 999.9", kind: "nhan", purity: 99.99,
    about: "Nhẫn trơn 999.9 là vàng ép thành chiếc nhẫn không hoa văn, cùng hàm lượng với vàng miếng nhưng không mang thương hiệu quốc gia, thường được mua để tích trữ với số tiền nhỏ theo từng chỉ. Giá trên trang là giá nhẫn trơn PNJ 999.9.",
  },
  {
    slug: "vang-24k", item: "pnj-24k", id: "pnj:24K", name: "Vàng nữ trang 24K", short: "vàng nữ trang 24K", kind: "trangsuc", purity: 99.99,
    about: "Vàng nữ trang 24K (999.9) là trang sức làm từ vàng gần như nguyên chất, mềm và có màu vàng đậm, hay gặp ở dây chuyền, lắc tay, kiềng cưới. Giá thu mua của tiệm thường trừ thêm công chế tác nên thấp hơn nhẫn trơn cùng tuổi.",
  },
  {
    slug: "vang-22k", item: "pnj-22k", id: "pnj:22K", name: "Vàng 22K (916)", short: "vàng 22K", kind: "trangsuc", purity: 91.6,
    about: "Vàng 22K hay vàng 916 chứa 91,6% vàng, phần còn lại là kim loại pha để tăng độ cứng. Loại này phổ biến trong trang sức cưới hỏi và vàng tây kiểu Ấn Độ, Trung Đông, giữ màu vàng đậm gần giống vàng 24K nhưng ít móp méo hơn.",
  },
  {
    slug: "vang-18k", item: "pnj-75", id: "pnj:75", name: "Vàng 18K (750)", short: "vàng 18K", kind: "trangsuc", purity: 75,
    about: "Vàng 18K (vàng 750) chứa 75% vàng, cứng hơn hẳn vàng 24K nên giữ được chi tiết nhỏ và gắn đá chắc, là lựa chọn thông dụng cho nhẫn kim cương, bông tai, trang sức thời trang. Màu có thể là vàng, trắng hoặc hồng tùy kim loại pha.",
  },
  {
    slug: "vang-14k", item: "pnj-58-5", id: "pnj:58.5", name: "Vàng 14K (585)", short: "vàng 14K", kind: "trangsuc", purity: 58.5,
    about: "Vàng 14K (vàng 585) chứa 58,5% vàng, bền và chịu va chạm tốt, giá mỗi chỉ thấp hơn vàng 18K đáng kể. Loại này hay dùng cho trang sức đeo hằng ngày, nhẫn nam, dây mảnh, nơi độ bền quan trọng hơn hàm lượng vàng.",
  },
  {
    slug: "vang-10k", item: "pnj-41", id: "pnj:41", name: "Vàng 10K (416)", short: "vàng 10K", kind: "trangsuc", purity: 41.6,
    about: "Vàng 10K (vàng 416) chứa khoảng 41,6% vàng, là tuổi vàng thấp nhất trong bảng PNJ. Trang sức 10K rẻ, cứng, ít trầy, phù hợp làm quà hoặc phụ kiện thời trang, nhưng khi bán lại giá trị chủ yếu nằm ở phần vàng nên mức thu mua thấp.",
  },
  {
    slug: "vang-the-gioi", item: "world-xau", id: "world:XAU", name: "Vàng thế giới (XAU)", short: "vàng thế giới", kind: "thegioi", purity: null,
    about: "Vàng thế giới (mã XAU) là giá giao ngay của một ounce troy vàng nguyên chất, tương đương 31,1035 gam, niêm yết bằng đô la Mỹ trên thị trường quốc tế. Đây là mốc mà giới kinh doanh dùng để so với giá vàng trong nước sau khi quy đổi tỷ giá.",
  },
];

export interface Currency {
  code: string; // ISO 4217
  slug: string; // URL /ty-gia/<slug>
  name: string;
  about: string;
}

/** Ngoai te co trang rieng: chi khi it nhat 1 ngan hang niem yet (xem programmatic.ts). Thu tu = thu tu hien thi. */
export const CURRENCIES: readonly Currency[] = [
  { code: "USD", name: "Đô la Mỹ", about: "Đô la Mỹ là tiền tệ của Hoa Kỳ do Cục Dự trữ Liên bang phát hành, đồng tiền chính trong thanh toán xuất nhập khẩu, vay nợ quốc tế và kiều hối gửi về Việt Nam." },
  { code: "EUR", name: "Euro", about: "Euro là đồng tiền chung của khu vực đồng euro do Ngân hàng Trung ương châu Âu quản lý, dùng ở Đức, Pháp, Ý và nhiều nước châu Âu khác, phổ biến với du học sinh và doanh nghiệp xuất khẩu sang EU." },
  { code: "JPY", name: "Yên Nhật", about: "Yên Nhật do Ngân hàng Trung ương Nhật Bản phát hành. Người Việt hay đổi yên khi đi du lịch, du học, xuất khẩu lao động hoặc nhận tiền thực tập sinh gửi về; tỷ giá yên được niêm yết cho từng một yên." },
  { code: "CNY", name: "Nhân dân tệ", about: "Nhân dân tệ là tiền tệ của Trung Quốc do Ngân hàng Nhân dân Trung Quốc phát hành, gắn với hoạt động buôn bán biên mậu, nhập hàng và du lịch. Nhiều ngân hàng chỉ mua chuyển khoản, không mua tiền mặt nhân dân tệ." },
  { code: "KRW", name: "Won Hàn Quốc", about: "Won là tiền tệ của Hàn Quốc do Ngân hàng Trung ương Hàn Quốc phát hành, quen thuộc với người lao động, du học sinh và khách du lịch Hàn Quốc. Một won có giá trị nhỏ nên tỷ giá thường chỉ vài chục đồng." },
  { code: "GBP", name: "Bảng Anh", about: "Bảng Anh là tiền tệ của Vương quốc Anh do Ngân hàng Trung ương Anh phát hành, một trong những đồng tiền có giá trị mỗi đơn vị cao nhất, thường dùng để đóng học phí và chi tiêu khi du học tại Anh." },
  { code: "AUD", name: "Đô Úc", about: "Đô la Úc là tiền tệ của Australia do Ngân hàng Dự trữ Australia phát hành, gắn với du học, định cư và xuất khẩu nông sản, khoáng sản; giá trị của nó thường biến động theo giá hàng hóa thế giới." },
  { code: "SGD", name: "Đô Singapore", about: "Đô la Singapore do Cơ quan Tiền tệ Singapore quản lý, quen thuộc với khách du lịch, người làm việc tại Singapore và doanh nghiệp giao thương qua trung tâm tài chính lớn của Đông Nam Á." },
  { code: "THB", name: "Baht Thái", about: "Baht là tiền tệ của Thái Lan do Ngân hàng Trung ương Thái Lan phát hành, được đổi nhiều trước các chuyến du lịch Bangkok, Pattaya, Phuket và trong buôn bán hàng tiêu dùng với Thái Lan." },
  { code: "TWD", name: "Đài tệ", about: "Tân Đài tệ là tiền tệ lưu hành tại Đài Loan, gắn với lao động Việt Nam làm việc tại đây và tiền gửi về gia đình. Ngân hàng thường chỉ mua bán Đài tệ tiền mặt, ít khi có giá chuyển khoản." },
  { code: "HKD", name: "Đô Hồng Kông", about: "Đô la Hồng Kông do Cơ quan Tiền tệ Hồng Kông quản lý theo cơ chế neo vào đô la Mỹ trong một biên độ hẹp, nên tỷ giá với đồng Việt Nam thường đi cùng chiều tỷ giá USD." },
  { code: "CAD", name: "Đô Canada", about: "Đô la Canada do Ngân hàng Trung ương Canada phát hành, thường được đổi khi du học, định cư hoặc thăm thân tại Canada; giá trị của nó chịu ảnh hưởng nhiều của giá dầu thô." },
  { code: "CHF", name: "Franc Thụy Sĩ", about: "Franc Thụy Sĩ do Ngân hàng Quốc gia Thụy Sĩ phát hành, được xem là đồng tiền trú ẩn an toàn trên thị trường quốc tế, giá trị mỗi đơn vị cao tương đương đồng euro." },
  { code: "MYR", name: "Ringgit Malaysia", about: "Ringgit là tiền tệ của Malaysia do Ngân hàng Negara Malaysia phát hành, dùng khi du lịch Kuala Lumpur, Penang hay làm việc tại Malaysia; nhiều ngân hàng chỉ giao dịch ringgit tiền mặt." },
  { code: "LAK", name: "Kíp Lào", about: "Kíp là tiền tệ của Lào do Ngân hàng Cộng hòa Dân chủ Nhân dân Lào phát hành. Một kíp có giá trị rất nhỏ so với đồng Việt Nam, thường gặp trong buôn bán qua các cửa khẩu biên giới Việt Nam và Lào." },
  { code: "RUB", name: "Rúp Nga", about: "Rúp là tiền tệ của Liên bang Nga do Ngân hàng Trung ương Nga phát hành. Đồng rúp ít được giao dịch tiền mặt tại Việt Nam và tỷ giá có thể dao động mạnh theo tình hình kinh tế, chính trị." },
  { code: "INR", name: "Rupee Ấn Độ", about: "Rupee là tiền tệ của Ấn Độ do Ngân hàng Dự trữ Ấn Độ phát hành, gắn với thương mại dược phẩm, dệt may và du lịch Ấn Độ. Tại Việt Nam rupee chủ yếu được niêm yết theo giá chuyển khoản." },
  { code: "DKK", name: "Krone Đan Mạch", about: "Krone Đan Mạch do Ngân hàng Quốc gia Đan Mạch phát hành và được neo trong biên độ hẹp với đồng euro, nên diễn biến tỷ giá với đồng Việt Nam thường gần với tỷ giá EUR." },
  { code: "NOK", name: "Krone Na Uy", about: "Krone Na Uy là tiền tệ của Na Uy do Ngân hàng Trung ương Na Uy phát hành; vì Na Uy xuất khẩu nhiều dầu khí nên giá trị đồng tiền này hay biến động theo giá năng lượng." },
  { code: "SEK", name: "Krona Thụy Điển", about: "Krona là tiền tệ của Thụy Điển do Ngân hàng Riksbank phát hành, quốc gia không dùng euro dù là thành viên EU; du học sinh và người lao động tại Thụy Điển là nhóm hay cần đổi đồng tiền này." },
  { code: "NZD", name: "Đô New Zealand", about: "Đô la New Zealand do Ngân hàng Dự trữ New Zealand phát hành, thường được đổi khi du học, du lịch hoặc làm việc theo chương trình kỳ nghỉ kết hợp lao động tại New Zealand." },
  { code: "KWD", name: "Dinar Kuwait", about: "Dinar Kuwait do Ngân hàng Trung ương Kuwait phát hành, là đơn vị tiền tệ có giá trị mỗi đơn vị cao nhất thế giới, nên một dinar đổi được hàng chục nghìn đồng Việt Nam." },
  { code: "SAR", name: "Riyal Ả Rập Xê Út", about: "Riyal là tiền tệ của Ả Rập Xê Út, được neo cố định với đô la Mỹ, thường gặp trong giao dịch của người lao động và doanh nghiệp xây dựng, xuất khẩu sang khu vực Trung Đông." },
  { code: "AED", name: "Dirham UAE", about: "Dirham là tiền tệ của Các Tiểu vương quốc Ả Rập Thống nhất, neo cố định với đô la Mỹ; người Việt hay cần dirham khi quá cảnh, du lịch hoặc làm việc tại Dubai và Abu Dhabi." },
].map((c) => ({ ...c, slug: c.code.toLowerCase() }));

export type FxBankSlug = "vietcombank" | "bidv" | "techcombank" | "vietinbank";
export type InterestBankSlug = "vietinbank" | "agribank";

export interface Bank {
  slug: string;
  name: string;
  fullName: string;
  /** Mo ta nguon du lieu that cua ngan hang nay tren trang. */
  feed: string;
  about: string;
}

export const BANKS: Record<FxBankSlug | InterestBankSlug, Bank> = {
  vietcombank: {
    slug: "vietcombank", name: "Vietcombank", fullName: "Ngân hàng TMCP Ngoại thương Việt Nam",
    feed: "tệp XML tỷ giá công khai của Vietcombank, máy chủ của trang đọc lại mười lăm phút một lần vì chính tệp này yêu cầu không gọi dày hơn năm phút",
    about: "Vietcombank là một trong bốn ngân hàng thương mại có vốn nhà nước chi phối và có mảng kinh doanh ngoại hối lớn, nên bảng tỷ giá của ngân hàng này thường được dùng làm mốc tham chiếu cho cả thị trường.",
  },
  bidv: {
    slug: "bidv", name: "BIDV", fullName: "Ngân hàng TMCP Đầu tư và Phát triển Việt Nam",
    feed: "bảng tỷ giá dạng JSON mà trang web chính thức của BIDV dùng để hiển thị, kèm giờ niêm yết do BIDV ghi",
    about: "BIDV là ngân hàng thương mại có vốn nhà nước với mạng lưới chi nhánh rộng khắp các tỉnh thành, niêm yết riêng giá mua tiền mặt theo nhóm mệnh giá cho đô la Mỹ.",
  },
  techcombank: {
    slug: "techcombank", name: "Techcombank", fullName: "Ngân hàng TMCP Kỹ Thương Việt Nam",
    feed: "dữ liệu tỷ giá dạng JSON trên trang công cụ tỷ giá của Techcombank, ngân hàng này cập nhật bảng nhiều lần trong ngày",
    about: "Techcombank là ngân hàng thương mại cổ phần tư nhân lớn, tách riêng giá bán tiền mặt và bán chuyển khoản, và chia giá mua đô la Mỹ theo ba nhóm mệnh giá tờ tiền.",
  },
  vietinbank: {
    slug: "vietinbank", name: "VietinBank", fullName: "Ngân hàng TMCP Công Thương Việt Nam",
    feed: "bảng tỷ giá và lãi suất dành cho khách hàng cá nhân hiển thị sẵn trên trang web chính thức của VietinBank",
    about: "VietinBank là ngân hàng thương mại có vốn nhà nước chi phối, công bố công khai bảng tỷ giá và biểu lãi suất tiết kiệm tại quầy cho khách hàng cá nhân trên website.",
  },
  agribank: {
    slug: "agribank", name: "Agribank", fullName: "Ngân hàng Nông nghiệp và Phát triển Nông thôn Việt Nam",
    feed: "biểu lãi suất tiền gửi khách hàng cá nhân mà trang web chính thức của Agribank nạp vào trang lãi suất",
    about: "Agribank là ngân hàng thương mại do Nhà nước nắm giữ toàn bộ vốn, có mạng lưới dày đặc ở khu vực nông thôn, và thường được người gửi tiết kiệm lớn tuổi ở các tỉnh lựa chọn.",
  },
};

export const FX_BANKS: readonly FxBankSlug[] = ["vietcombank", "bidv", "techcombank", "vietinbank"];
export const INTEREST_BANKS: readonly InterestBankSlug[] = ["vietinbank", "agribank"];

export interface Term {
  months: number;
  slug: string; // URL /lai-suat/<ngan-hang>/<slug>
  label: string;
}

/** 6 ky han cua spec 3.2 (/lai-suat/[ngan-hang]/[ky-han]). */
export const TERMS: readonly Term[] = [1, 3, 6, 9, 12, 24].map((m) => ({ months: m, slug: `${m}-thang`, label: `${m} tháng` }));

export const goldBySlug = (s: string) => GOLD_TYPES.find((g) => g.slug === s);
export const currencyBySlug = (s: string) => CURRENCIES.find((c) => c.slug === s);
export const termBySlug = (s: string) => TERMS.find((t) => t.slug === s);
export const isFxBank = (s: string): s is FxBankSlug => (FX_BANKS as readonly string[]).includes(s);
export const isInterestBank = (s: string): s is InterestBankSlug => (INTEREST_BANKS as readonly string[]).includes(s);
