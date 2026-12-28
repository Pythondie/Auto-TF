// Danh muc cong cu SEO (Phase 2) - NGUON DUY NHAT cho: route /<slug>, trang cum (/tai-chinh, /anh-pdf), sitemap,
// JSON-LD, lien ket "Cong cu lien quan". Them cong cu moi: them 1 muc vao TOOLS (+ 1 file app/<slug>/page.js goi ToolPage).
// Chi du lieu thuan (khong React) -> dung duoc o server, client, test.
//
// Quy tac noi dung (kiem trong tests/tools-registry.test.mjs):
//   title <= 36 ky tu (template " · Website của Trọng Đại" them 24 -> <title> <= 60) · description 140-160 ky tu
//   intro 80-120 chu · 3-5 buoc · 5-8 FAQ, moi tra loi 40-80 chu · 4-6 lien ket lien quan · tong >= 600 chu.
//   Khong bia so lieu / nguon, khong hua loi nhuan.

export type ClusterId = "tai-chinh" | "anh-pdf";
export type IconName = "coins" | "landmark" | "ruler" | "calculator" | "image" | "file" | "bell" | "calendar";

export interface Faq { q: string; a: string }
export interface Link { href: string; label: string; note: string; icon: IconName }

export interface Tool {
  slug: string;
  cluster: ClusterId;
  /** Tieu de trang (khong gom ten site). */
  title: string;
  /** <h1> - chua dung tu khoa chinh. */
  h1: string;
  description: string;
  keywords: string[];
  icon: IconName;
  /** Ten ngan (the, breadcrumb, JSON-LD). */
  name: string;
  /** Mo cong cu dang cua so tren Sanh (modal cu van giu). */
  appHref: string;
  category: "FinanceApplication" | "MultimediaApplication" | "UtilitiesApplication";
  features: string[];
  changeFrequency: "hourly" | "daily" | "weekly" | "monthly";
  priority: number;
  intro: string;
  steps: string[];
  /** Khoi giai thich them (sau cong cu): moi phan tu = 1 doan. */
  notes: { heading: string; paragraphs: string[] };
  faq: Faq[];
  /** Lien ket ngoai registry (cong cu dang cua so, trang cum) - cong voi cong cu cung cum de du 4-6 lien ket. */
  related: Link[];
}

export interface Cluster {
  id: ClusterId;
  path: string;
  title: string;
  h1: string;
  description: string;
  name: string;
  /** Mo ta cum ~300 chu, moi phan tu = 1 doan. */
  body: string[];
  extra: Link[];
}

const DONVI: Link = { href: "/?app=tienich&tab=donvi", label: "Đổi đơn vị", note: "Lượng, chỉ, gam, ounce và hơn chục nhóm đơn vị khác.", icon: "ruler" };
const MAYTINH: Link = { href: "/?app=calculator", label: "Máy tính", note: "Máy tính khoa học và đổi hệ cơ số ngay trên trình duyệt.", icon: "calculator" };
// Lien ket theo ngu canh (Task 52): nguoi xem gia hay can bao khi gia cham muc; chon ngay tot truoc khi mua tai san (vang)
const CANH_BAO: Link = { href: "/canh-bao", label: "Cảnh báo giá qua Telegram", note: "Bot nhắn khi giá vàng, tỷ giá chạm mức bạn đặt; 1 cảnh báo miễn phí.", icon: "bell" };
const NGAY_TOT: Link = { href: "/ngay-tot", label: "Xem ngày tốt", note: "Chọn ngày hợp để mua tài sản, ký hợp đồng, khai trương theo lịch vạn sự.", icon: "calendar" };
const HUB_TAICHINH: Link = { href: "/tai-chinh", label: "Tất cả công cụ tài chính", note: "Giá vàng, tỷ giá và các công cụ tính toán tiền bạc miễn phí.", icon: "landmark" };

export const TOOLS: Tool[] = [
  {
    slug: "gia-vang",
    cluster: "tai-chinh",
    title: "Giá vàng hôm nay: SJC, nhẫn 9999",
    h1: "Giá vàng hôm nay",
    description: "Giá vàng hôm nay: vàng miếng SJC, nhẫn trơn 9999 và vàng nữ trang PNJ (mua vào, bán ra, chênh lệch), giá vàng thế giới quy đổi và máy tính tiền vàng.",
    keywords: ["giá vàng hôm nay", "giá vàng SJC", "giá vàng nhẫn 9999", "giá vàng PNJ", "giá vàng thế giới"],
    icon: "coins",
    name: "Giá vàng",
    appHref: "/?app=tienich&tab=vang",
    category: "FinanceApplication",
    features: ["Giá vàng miếng SJC", "Nhẫn trơn và vàng nữ trang PNJ", "Giá vàng thế giới quy đổi VND/lượng", "Máy tính tiền vàng theo phân, chỉ, lượng"],
    changeFrequency: "hourly",
    priority: 0.9,
    intro:
      "Trang này gom giá vàng hôm nay từ những nơi người Việt hay xem nhất: vàng miếng SJC, nhẫn trơn 999.9 và vàng nữ trang của PNJ, kèm giá vàng thế giới đã quy đổi ra đồng trên một lượng. Bảng ghi rõ giá mua vào, bán ra và mức chênh lệch, nên bạn biết ngay nếu mua hôm nay rồi bán lại thì mất bao nhiêu. Bên dưới có máy tính tiền vàng theo phân, chỉ, lượng để ước lượng nhanh trước khi ra tiệm. Công cụ miễn phí hoàn toàn, không cần đăng ký, chạy được trên điện thoại lẫn máy tính và tự cập nhật khoảng mười phút một lần.",
    steps: [
      "Xem hai ô nổi bật ở đầu bảng: giá vàng miếng chính và giá vàng thế giới quy đổi.",
      "Dò bảng giá theo loại vàng bạn quan tâm, mỗi dòng có giá mua vào và bán ra tính theo đồng trên lượng.",
      "Ở phần Tính tiền vàng, nhập số lượng, chọn phân, chỉ hoặc lượng và chọn loại vàng.",
      "Đọc hai kết quả: số tiền tiệm trả khi bạn bán và số tiền cần trả khi bạn mua.",
      "Bấm nút làm mới hoặc tải lại trang để lấy giá mới nhất trước khi giao dịch.",
    ],
    notes: {
      heading: "Đọc bảng giá vàng thế nào cho đúng",
      paragraphs: [
        "Giá mua vào là giá tiệm trả khi bạn bán vàng cho họ, giá bán ra là giá bạn phải trả khi mua. Khoảng cách giữa hai con số là chênh lệch mua bán, cũng là khoản bạn chịu ngay khi mua rồi bán lại trong cùng ngày. Chênh lệch càng rộng thì cần giá tăng càng nhiều mới hoà vốn.",
        "Đơn vị trong bảng là đồng trên một lượng. Một lượng (còn gọi là một cây) bằng mười chỉ, tức 37,5 gam; một chỉ bằng mười phân. Vàng thế giới niêm yết theo đô la Mỹ trên một ounce troy (31,1035 gam), nên trang quy đổi qua tỷ giá USD để bạn so sánh cùng đơn vị với vàng trong nước.",
        "Giá trên trang là giá tham khảo lấy tự động từ nguồn công khai, có thể chậm vài phút so với bảng điện tử tại cửa hàng. Khi giao dịch số tiền lớn, hãy hỏi lại giá chốt của tiệm hoặc ngân hàng.",
      ],
    },
    faq: [
      { q: "Giá vàng trên trang lấy từ đâu?", a: "Giá vàng miếng và vàng nhẫn lấy từ dữ liệu công khai của PNJ (khi PNJ không trả lời thì dùng SJC dự phòng), giá vàng thế giới lấy từ gold-api.com, tỷ giá quy đổi lấy từ open.er-api.com. Máy chủ của trang tự gom các nguồn này và lưu tạm khoảng mười phút, trình duyệt của bạn không gọi thẳng tới nguồn nào." },
      { q: "Bao lâu thì giá được cập nhật một lần?", a: "Máy chủ làm mới giá khoảng mười phút một lần. Nếu một nguồn tạm thời không trả lời, trang vẫn hiện số liệu lần gần nhất lấy được kèm thời điểm cập nhật thay vì để bảng trống hay hiện số không. Bạn có thể bấm làm mới để lấy bản mới nhất." },
      { q: "Vì sao giá vàng miếng SJC thường cao hơn giá thế giới quy đổi?", a: "Giá vàng trong nước phụ thuộc cung cầu tại Việt Nam, chi phí nhập khẩu, gia công và cách quản lý thị trường vàng miếng, nên thường không bằng giá thế giới sau khi đổi tiền. Trang hiện cả hai con số cạnh nhau để bạn tự thấy mức chênh hiện tại, không đưa ra dự đoán hay lời khuyên đầu tư." },
      { q: "Vàng nhẫn 9999 và vàng nữ trang 18K khác nhau thế nào?", a: "Vàng 9999 (999.9) có hàm lượng vàng 99,99%, thường là nhẫn trơn hoặc vàng miếng. Vàng 18K hay vàng 750 chỉ chứa 75% vàng, phần còn lại là kim loại khác để cứng hơn, dễ chế tác trang sức. Vì hàm lượng thấp hơn nên giá mỗi lượng của vàng 18K thấp hơn đáng kể." },
      { q: "Máy tính tiền vàng tính như thế nào?", a: "Máy tính đổi số lượng bạn nhập ra lượng (mười chỉ hoặc một trăm phân bằng một lượng) rồi nhân với giá của loại vàng đã chọn. Kết quả bên trái dùng giá mua vào, tức số tiền tiệm trả khi bạn bán; bên phải dùng giá bán ra, tức số tiền bạn phải trả khi mua." },
      { q: "Tôi có thể dùng giá trên trang để mua bán thật không?", a: "Đây là giá tham khảo để bạn nắm mặt bằng chung trước khi giao dịch. Mỗi cửa hàng, chi nhánh có thể niêm yết khác nhau và thay đổi trong ngày. Trước khi mua hoặc bán, hãy hỏi giá chốt trực tiếp tại nơi giao dịch và giữ hoá đơn đầy đủ." },
      { q: "Dùng công cụ có mất phí hay cần tài khoản không?", a: "Không. Trang xem giá vàng và máy tính tiền vàng hoàn toàn miễn phí, không cần đăng ký hay cài ứng dụng. Mọi phép tính chạy ngay trong trình duyệt của bạn, số liệu bạn nhập không được gửi lên máy chủ." },
    ],
    related: [CANH_BAO, NGAY_TOT, HUB_TAICHINH, DONVI, MAYTINH],
  },
  {
    slug: "ty-gia",
    cluster: "tai-chinh",
    title: "Tỷ giá USD và ngoại tệ hôm nay",
    h1: "Tỷ giá ngoại tệ hôm nay",
    description: "Tỷ giá ngoại tệ hôm nay so với VND: USD, EUR, JPY, CNY, KRW, AUD và hơn 10 đồng tiền khác, kèm máy đổi tiền hai chiều. Miễn phí, xem ngay, không cần cài đặt.",
    keywords: ["tỷ giá ngoại tệ hôm nay", "tỷ giá hôm nay", "tỷ giá USD", "tỷ giá ngoại tệ", "đổi tiền", "tỷ giá yên nhật", "tỷ giá won"],
    icon: "landmark",
    name: "Tỷ giá ngoại tệ",
    appHref: "/?app=tienich&tab=tygia",
    category: "FinanceApplication",
    features: ["Tỷ giá 18 ngoại tệ so với VND", "Đổi tiền hai chiều", "Chọn nhanh đồng tiền từ bảng"],
    changeFrequency: "daily",
    priority: 0.8,
    intro:
      "Công cụ tỷ giá ngoại tệ này cho biết một đơn vị ngoại tệ bằng bao nhiêu đồng, với các đồng tiền người Việt hay dùng nhất: đô la Mỹ, euro, yên Nhật, nhân dân tệ, won Hàn, đô Úc và hơn mười đồng khác. Phần đổi tiền tính hai chiều, từ ngoại tệ sang đồng hoặc ngược lại, kết quả hiện ngay khi bạn gõ. Trang hợp cho người chuẩn bị đi du lịch, du học, mua hàng nước ngoài hay nhận tiền từ người thân. Công cụ miễn phí, không cần tài khoản và dùng tốt trên điện thoại.",
    steps: [
      "Nhập số tiền cần đổi vào ô Đổi tiền.",
      "Chọn đồng ngoại tệ trong danh sách, hoặc bấm thẳng vào một dòng trong bảng tỷ giá.",
      "Bấm nút mũi tên để đảo chiều: từ ngoại tệ sang đồng hoặc từ đồng sang ngoại tệ.",
      "Đọc kết quả lớn ngay bên dưới; kết quả tự cập nhật mỗi khi bạn sửa số.",
    ],
    notes: {
      heading: "Tỷ giá trên trang khác giá ngân hàng ở đâu",
      paragraphs: [
        "Con số trên trang là tỷ giá tham chiếu quốc tế, tức mức trung bình giữa giá mua và giá bán trên thị trường ngoại hối, lấy từ open.er-api.com và cập nhật mỗi ngày một lần. Nó phù hợp để ước lượng nhanh xem một khoản tiền tương đương bao nhiêu.",
        "Khi mua bán thật, ngân hàng niêm yết ba mức: mua tiền mặt, mua chuyển khoản và bán ra. Giá bán luôn cao hơn giá mua, và cả hai có thể lệch so với tỷ giá tham chiếu. Ngoài ra Ngân hàng Nhà nước công bố tỷ giá trung tâm hằng ngày làm mốc cho biên độ giao dịch của các ngân hàng.",
        "Vì vậy hãy coi kết quả trên trang là con số tham khảo. Trước khi đổi tiền số lượng lớn, xem bảng tỷ giá của chính ngân hàng hoặc điểm đổi tiền bạn định giao dịch.",
      ],
    },
    faq: [
      { q: "Tỷ giá trên trang lấy từ đâu và cập nhật khi nào?", a: "Tỷ giá lấy từ dịch vụ công khai open.er-api.com, tính theo đồng đô la Mỹ rồi quy ra đồng Việt Nam cho từng ngoại tệ. Nguồn này cập nhật mỗi ngày một lần. Máy chủ của trang lưu tạm kết quả nên trình duyệt của bạn không gọi thẳng tới nguồn dữ liệu." },
      { q: "Vì sao tỷ giá ở đây khác bảng tỷ giá của ngân hàng?", a: "Trang hiển thị tỷ giá tham chiếu, là mức giữa của thị trường quốc tế. Ngân hàng cộng thêm biên mua bán và niêm yết riêng giá mua tiền mặt, mua chuyển khoản và giá bán, nên con số thực tế bạn nhận hoặc trả sẽ khác một chút so với tỷ giá trên trang." },
      { q: "Đổi tiền hai chiều dùng như thế nào?", a: "Mặc định công cụ đổi từ ngoại tệ sang đồng. Bấm nút có hai mũi tên để đảo chiều, khi đó số bạn nhập được hiểu là đồng Việt Nam và kết quả là số ngoại tệ tương ứng. Đồng tiền đang chọn được nhớ trên máy cho lần sau." },
      { q: "Trang có tỷ giá đô la chợ đen không?", a: "Không. Trang không có nguồn dữ liệu chợ đen đủ tin cậy nên không hiển thị và không đoán con số. Mua bán ngoại tệ ngoài tổ chức tín dụng được phép cũng có thể vi phạm quy định quản lý ngoại hối, vì vậy nên giao dịch tại ngân hàng hoặc đại lý đổi tiền hợp pháp." },
      { q: "Tôi đi du lịch thì nên đổi tiền ở đâu?", a: "Trang không khuyến nghị nơi đổi cụ thể. Bạn có thể dùng công cụ để biết số tiền cần mang theo, rồi so bảng tỷ giá của vài ngân hàng hoặc điểm đổi tiền được cấp phép, chú ý phí rút tiền và phí chuyển đổi ngoại tệ khi dùng thẻ ở nước ngoài." },
      { q: "Có thể xem tỷ giá khi mất mạng không?", a: "Khi mở công cụ trên Sảnh, lần tải gần nhất được lưu trong trình duyệt nên bạn vẫn xem lại được tỷ giá cũ khi mạng chập chờn. Thời điểm cập nhật luôn hiện cạnh nút làm mới để bạn biết số liệu đã cũ bao lâu." },
    ],
    related: [CANH_BAO, HUB_TAICHINH, DONVI, MAYTINH],
  },
];

export const CLUSTERS: Cluster[] = [
  {
    id: "tai-chinh",
    path: "/tai-chinh",
    title: "Công cụ tài chính miễn phí",
    h1: "Công cụ tài chính miễn phí",
    name: "Tài chính",
    description: "Công cụ tài chính miễn phí cho người Việt: giá vàng hôm nay, tỷ giá ngoại tệ, đổi tiền và máy tính, số liệu cập nhật tự động, ghi rõ nguồn, không cần đăng ký.",
    body: [
      "Cụm công cụ tài chính gom những thứ người Việt tra cứu gần như mỗi ngày: giá vàng, tỷ giá ngoại tệ và các phép tính tiền bạc thường gặp. Mỗi công cụ có trang riêng, mở ra là dùng được ngay, không quảng cáo chen ngang, không bắt đăng ký và chạy tốt trên điện thoại.",
      "Số liệu thị trường như giá vàng và tỷ giá được máy chủ của trang lấy tự động từ nguồn công khai, lưu tạm trong vài phút đến một ngày tuỳ nguồn, rồi mới gửi tới bạn. Trình duyệt của bạn không gọi thẳng tới trang nguồn. Mỗi bảng đều ghi nguồn và thời điểm cập nhật; khi nguồn tạm thời lỗi, trang hiện số liệu gần nhất kèm nhãn thời gian chứ không tự bịa ra con số.",
      "Hiện cụm có trang giá vàng hôm nay với bảng vàng miếng SJC, nhẫn trơn và vàng nữ trang PNJ kèm máy tính tiền vàng, cùng trang tỷ giá ngoại tệ với máy đổi tiền hai chiều. Hai trang dùng chung một nguồn dữ liệu thị trường nên con số luôn khớp nhau, ví dụ giá vàng thế giới quy đổi dùng đúng tỷ giá đô la Mỹ đang hiển thị.",
      "Các phép tính như quy đổi tiền vàng hay đổi ngoại tệ chạy hoàn toàn trong trình duyệt. Con số bạn nhập không được gửi lên máy chủ hay lưu lại ở đâu ngoài chính máy của bạn.",
      "Mọi con số trên trang chỉ để tham khảo. Trang không đưa lời khuyên đầu tư, không dự đoán giá và không hứa hẹn lợi nhuận. Trước khi giao dịch thật, bạn nên đối chiếu với giá niêm yết của ngân hàng hoặc cửa hàng nơi mình giao dịch. Cụm sẽ có thêm công cụ mới theo thời gian; mỗi công cụ đều có hướng dẫn và phần câu hỏi thường gặp để bạn hiểu rõ cách tính.",
    ],
    extra: [DONVI, MAYTINH],
  },
  {
    id: "anh-pdf",
    path: "/anh-pdf",
    title: "Công cụ ảnh và PDF online",
    h1: "Công cụ ảnh và PDF online",
    name: "Ảnh & PDF",
    description: "Công cụ ảnh và PDF online miễn phí: nén ảnh, đổi định dạng, cắt ảnh, ghép ảnh thành PDF. Xử lý ngay trong trình duyệt, ảnh không bị tải lên máy chủ nào cả.",
    body: [
      "Cụm công cụ ảnh và PDF dành cho những việc nhỏ nhưng gặp hằng ngày: nén ảnh cho nhẹ trước khi gửi, đổi định dạng ảnh, cắt ảnh đúng khung, hoặc ghép nhiều ảnh chụp giấy tờ thành một tệp PDF.",
      "Nguyên tắc của cụm này là xử lý ngay trên máy của bạn. Ảnh và tài liệu được đọc và biến đổi bên trong trình duyệt, không tải lên máy chủ nào, nên giấy tờ cá nhân không rời khỏi thiết bị và tốc độ chỉ phụ thuộc vào máy bạn đang dùng.",
      "Các công cụ đang được xây dựng và sẽ xuất hiện ở đây khi sẵn sàng. Mỗi công cụ sẽ có trang riêng với hướng dẫn từng bước, phần câu hỏi thường gặp và liên kết tới các công cụ cùng nhóm. Tất cả miễn phí, không cần tài khoản, không gắn hình mờ lên ảnh của bạn.",
      "Chọn đúng định dạng giúp ảnh vừa nhẹ vừa đẹp. JPEG hợp với ảnh chụp nhiều màu vì nén mạnh, đổi lại mất một ít chi tiết mỗi lần lưu. PNG giữ nguyên từng điểm ảnh và hỗ trợ nền trong suốt, hợp với ảnh chụp màn hình, logo, chữ, nhưng dung lượng lớn hơn. WebP là định dạng mới hơn, thường nhẹ hơn JPEG ở cùng chất lượng và được các trình duyệt hiện đại hỗ trợ.",
      "Với giấy tờ, gom nhiều ảnh chụp vào một tệp PDF giúp người nhận mở và in dễ hơn, thứ tự trang cũng không bị xáo trộn như khi gửi từng ảnh rời. Trước khi gửi, nên cắt bỏ phần viền thừa và xoay ảnh cho thẳng để tệp gọn và dễ đọc.",
      "Trong lúc chờ, bạn có thể dùng các tiện ích khác trên Sảnh như ghi chú, máy tính hay đổi đơn vị, cũng chạy hoàn toàn trong trình duyệt.",
    ],
    extra: [DONVI, MAYTINH],
  },
];

export const toolBySlug = (slug: string): Tool | undefined => TOOLS.find((t) => t.slug === slug);
export const clusterById = (id: ClusterId): Cluster | undefined => CLUSTERS.find((c) => c.id === id);
export const toolsInCluster = (id: ClusterId): Tool[] => TOOLS.filter((t) => t.cluster === id);
/** Trang cum chi duoc index khi co it nhat 1 cong cu (trang rong = noi dung mong -> noindex, ngoai sitemap). */
export const clusterIndexable = (id: ClusterId): boolean => toolsInCluster(id).length > 0;

/** Cong cu lien quan: cong cu cung cum (tru chinh no) + lien ket them, toi da 6. */
export function relatedLinks(tool: Tool): Link[] {
  const same: Link[] = toolsInCluster(tool.cluster)
    .filter((t) => t.slug !== tool.slug)
    .map((t) => ({ href: `/${t.slug}`, label: t.name, note: t.description.split(":")[0], icon: t.icon }));
  return [...same, ...tool.related].slice(0, 6);
}

/** Dem chu (tieng Viet: tach theo khoang trang). */
export const wordCount = (s: string): number => s.split(/\s+/).filter(Boolean).length;

/** Tong so chu noi dung tinh cua 1 trang cong cu (chua tinh du lieu dong cua cong cu). */
export function toolWordCount(t: Tool): number {
  const parts = [t.h1, t.intro, ...t.steps, t.notes.heading, ...t.notes.paragraphs, ...t.faq.flatMap((f) => [f.q, f.a]), ...relatedLinks(t).flatMap((l) => [l.label, l.note])];
  return parts.reduce((n, p) => n + wordCount(p), 0);
}
