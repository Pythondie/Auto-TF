// /an-danh - tai tien ich trinh duyet "Ẩn danh" (xem story Instagram / Facebook / TikTok khong gui bao "da xem", tai video
// TikTok 1 cham khong logo) + huong dan cai chi tiet.
// Noi dung that render tu may chu (khong can JS). Phien ban / quyen doc thang tu manifest.json (khong ghi tay -> khong lech).
// File tai ve: /tai-ve/an-danh-trongdai.zip (dong goi luc build tu web/extension/an-danh).
// App Android (#android): chi hien nut tai khi deploy da dat APK that vao public/tai-ve (lib/apk-release.js).
import Link from "next/link";
import { Download, EyeOff, Lock, ShieldCheck, Smartphone, Video } from "lucide-react";
import { CinemaShell } from "../cinema/_ui/ui";
import JsonLd from "../_components/JsonLd";
import { Faq } from "../_components/tools/ToolPage";
import { buttonClass } from "../_ui/Button";
import { pageMeta, SITE_NAME, SITE_URL } from "@/lib/seo";
import { faqLd } from "@/lib/tools/ld";
import { ZIP_NAME } from "@/lib/extension-pack";
import manifest from "@/extension/an-danh/manifest.json";
import { APK_VERSION, apkRelease, colonHex, formatBytes } from "@/lib/apk-release";
import CopyText from "./CopyText";

const PATH = "/an-danh";
const DOWNLOAD = `/tai-ve/${ZIP_NAME}`;
const DESCRIPTION = "Tải tiện ích Diejj134 cho Chrome, Cốc Cốc, Edge: xem story Instagram, Facebook, TikTok không gửi báo “đã xem”, tải video TikTok 1 chạm không logo. Miễn phí, kèm hướng dẫn cài từng bước.";

export const metadata = pageMeta({ title: "Xem story ẩn danh, tải video TikTok – tiện ích", description: DESCRIPTION, path: PATH, dash: true });
// CSP nonce -> render theo request
export const dynamic = "force-dynamic";

const H2 = "font-heading text-3xl font-semibold text-stone-100";
const CARD = "rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3";

const BROWSERS = [
  { name: "Chrome", url: "chrome://extensions", dev: "Chế độ dành cho nhà phát triển", load: "Tải tiện ích đã giải nén" },
  { name: "Cốc Cốc", url: "coccoc://extensions", dev: "Chế độ dành cho nhà phát triển", load: "Tải tiện ích đã giải nén" },
  { name: "Microsoft Edge", url: "edge://extensions", dev: "Chế độ nhà phát triển (thanh bên trái)", load: "Tải tiện ích đã giải nén (Load unpacked)" },
  { name: "Brave", url: "brave://extensions", dev: "Developer mode", load: "Load unpacked" },
  { name: "Opera", url: "opera://extensions", dev: "Chế độ nhà phát triển (Developer mode)", load: "Load unpacked" },
];

const STEPS = [
  {
    title: "Tải file về máy",
    body: <>Bấm nút <b>Tải tiện ích</b> ở trên. File <code className="font-mono text-stone-100">{ZIP_NAME}</code> sẽ nằm trong thư mục <b>Tải xuống</b> (Downloads).</>,
  },
  {
    title: "Giải nén",
    body: <>Trên Windows, chuột phải vào file và chọn <b>Giải nén tất cả…</b> (Extract All), rồi bấm <b>Giải nén</b>. Trên macOS, bấm đúp vào file. Bạn sẽ được một thư mục <b>an-danh-trongdai</b>, mở ra thấy file <code className="font-mono text-stone-100">manifest.json</code>.</>,
  },
  {
    title: "Để thư mục ở chỗ cố định",
    body: <>Kéo thư mục đó vào chỗ ít đụng tới, ví dụ <b>Tài liệu</b> (Documents). Trình duyệt chạy tiện ích <b>trực tiếp từ thư mục này</b>: cài xong mà xoá, đổi tên hay di chuyển thư mục thì tiện ích sẽ ngừng chạy.</>,
  },
  {
    title: "Mở trang quản lý tiện ích",
    body: <>Bấm vào ô địa chỉ của trình duyệt, dán địa chỉ tương ứng ở bảng bên dưới (bấm vào địa chỉ để sao chép) rồi nhấn <b>Enter</b>. Trình duyệt không cho bấm thẳng liên kết dạng này từ trang web, nên bạn phải tự dán.</>,
  },
  {
    title: "Bật chế độ nhà phát triển",
    body: <>Gạt công tắc <b>Chế độ dành cho nhà phát triển</b> (Developer mode), thường nằm ở <b>góc trên bên phải</b>; riêng Edge nằm ở thanh bên trái. Sau khi bật sẽ hiện thêm một hàng nút.</>,
  },
  {
    title: "Tải tiện ích đã giải nén",
    body: <>Bấm <b>Tải tiện ích đã giải nén</b> (Load unpacked), chọn thư mục <b>an-danh-trongdai</b> ở bước 3 (thư mục <b>có chứa</b> manifest.json), rồi bấm <b>Chọn thư mục</b>. Danh sách sẽ hiện thẻ <b>{manifest.name}</b>.</>,
  },
  {
    title: "Ghim lên thanh công cụ",
    body: <>Bấm biểu tượng <b>mảnh ghép</b> 🧩 cạnh ô địa chỉ, rồi bấm <b>ghim</b> 📌 cạnh “Diejj134”. Biểu tượng mặt nạ sẽ hiện trên thanh công cụ. Bấm vào đó để bật / tắt từng loại.</>,
  },
  {
    title: "Tải lại Instagram / Facebook / TikTok và thử",
    body: <>Tab Instagram, Facebook hay TikTok nào đang mở thì nhấn <b>F5</b> để tải lại. Mở một story bất kỳ: góc dưới màn hình hiện <b>“🕵️ Diejj134: đã chặn báo ‘đã xem’ story…”</b> rồi tự biến mất. Vậy là đã chạy (tiện ích không đếm, không ghi lại gì). Trên TikTok, bấm biểu tượng mặt nạ sẽ thấy nút <b>⬇ Tải video</b> và <b>⚙ Công cụ</b>.</>,
  },
];

// Bảo vệ thêm (v1.3). Tin nhắn ghi rõ Beta + giới hạn mã hoá đầu cuối: không hứa điều chưa kiểm chứng.
const PRIVACY = [
  { title: "Tin nhắn không báo “đã xem” (bật sẵn từ 1.6)", body: <>Mở tin nhắn trên <b>messenger.com</b>, <b>facebook.com</b> hoặc <b>instagram.com</b> mà không gửi báo “đã xem”, “đang nhập…”. Chặn 3 lớp: (1) bỏ riêng gói “đã đọc” / “đang nhập” trước khi gửi – đọc đúng kiểu gửi mới của Messenger (2026) và cả gói Instagram gửi từ luồng chạy nền (SharedWorker); gói lẫn với việc khác (gửi tin, thả cảm xúc) thì phần đó vẫn đi nguyên vẹn, trang không bị kẹt; (2) ở trang tin nhắn, trang tưởng bạn đang ở tab khác nên không đánh dấu đã đọc từ gốc – có tác dụng cả cuộc trò chuyện mã hoá đầu cuối (ổ khoá); (3) dự phòng cuối: <b>“tắt ‘Đã xem’ gốc của tài khoản”</b>, giống tự tắt “Thông báo đã đọc” trong cài đặt Messenger (khi đó bạn cũng không thấy người khác đã xem). Phần tin nhắn chạy âm thầm, không hiện thông báo. Bạn trả lời thì người kia vẫn biết bạn đã đọc.</> },
  { title: "Zalo Web không báo “đã xem” (bật sẵn từ 1.6)", body: <>Đọc tin trên <b>chat.zalo.me</b> (cả tin 1-1 lẫn nhóm) mà không gửi “đã xem”, và ẩn “đang soạn tin…”; tuỳ chọn không báo “đã nhận”. Bản 1.6 chặn đúng đường dẫn Zalo đang dùng và không cần cấp thêm quyền: trình duyệt tự chặn đúng các yêu cầu đó, tiện ích không đọc được trang Zalo. Chỉ áp dụng Zalo trên trình duyệt, không áp dụng app Zalo (Nhật ký Zalo chỉ có trong app nên không chặn được).</> },
  { title: "Hỏi lại trước khi lộ tên", body: <>Đang xem story ẩn danh mà lỡ tay thả tim, thả cảm xúc hay gửi trả lời thì người đăng sẽ thấy tên bạn. Tiện ích hỏi lại trước khi gửi; bấm <b>Huỷ</b> là không có gì được gửi đi.</> },
  { title: "Link sạch", body: <>Bấm link trên Facebook / Instagram sẽ mở thẳng trang đích, không đi vòng qua <code className="font-mono">l.facebook.com</code> để bị ghi lại. Mã theo dõi (<code className="font-mono">fbclid</code>, <code className="font-mono">igsh</code>, <code className="font-mono">_t</code>, <code className="font-mono">_r</code>, <code className="font-mono">utm_…</code>) được bỏ khi bấm và khi sao chép link, nên người nhận không biết link đến từ tài khoản nào.</> },
  { title: "Facebook gọn hơn", body: <>Tắt sẵn, bật trong biểu tượng mặt nạ: <b>ẩn quảng cáo</b> (bài “Được tài trợ”), <b>ẩn bài “Gợi ý cho bạn”</b> từ trang / nhóm bạn chưa theo dõi, và <b>không tự tải lại News Feed</b> khi bạn quay lại tab (đang đọc dở không bị nhảy mất bài).</> },
  { title: "Ảnh Instagram, video Threads", body: <>Tắt sẵn: <b>chuột phải vào ảnh / video</b> Instagram, Threads để lưu; <b>phóng to ảnh</b> trên Instagram, Facebook, Threads (đưa chuột vào ảnh rồi bấm Ctrl 2 lần, có nút mở ảnh gốc); nút <b>⬇ tải video Threads</b> hiện khi đưa chuột vào video.</> },
  { title: "Tạm tắt 1 phím, chặn theo dõi", body: <>Nhấn <b>Alt+Shift+A</b> (hoặc công tắc tổng trong biểu tượng mặt nạ) để tạm tắt / bật lại. Khi đang tắt, biểu tượng hiện chữ <b>TẮT</b>, nên lúc nào bạn cũng biết mình có đang ẩn danh hay không. Tuỳ chọn <b>Chặn gửi dữ liệu theo dõi hành vi</b> (Beta) chặn các địa chỉ ghi nhật ký hành vi của TikTok, Facebook, Instagram.</> },
];

const TIKTOK = [
  { title: "Xem story TikTok ẩn danh", body: <>Khi bạn xem story trên tiktok.com, trang gửi yêu cầu <code className="font-mono">story/view</code> để ghi tên bạn vào danh sách người xem. Tiện ích chặn yêu cầu đó (và cả thống kê lượt xem video, có thể tắt trong biểu tượng mặt nạ). Thả tim, bình luận, theo dõi vẫn hoạt động bình thường.</> },
  { title: "Tải video 1 chạm, không logo", body: <>Đang xem video nào thì bấm biểu tượng mặt nạ trên thanh công cụ › <b>⬇ Tải video</b>. Tiện ích không chèn nút nào lên trang TikTok (muốn có nút nổi thì bật trong biểu tượng mặt nạ). File <code className="font-mono">tiktok_@tênkênh_mãvideo.mp4</code> được lưu vào thư mục <b>Tải xuống</b> (hoặc Tải xuống / TikTok). Đây là bản gốc của trình phát web, không chèn logo TikTok, tải thẳng từ máy chủ video của TikTok về máy bạn, không qua máy chủ nào khác.</> },
  { title: "Xem hồ sơ ẩn danh", body: <>Ở trang cá nhân một kênh (tiktok.com/@tên), bấm biểu tượng mặt nạ › <b>🕵️ Xem ẩn danh</b>: hồ sơ và video công khai của kênh mở ở <Link href="/mang-xa-hoi" prefetch={false} className="text-accent-300 underline underline-offset-4">Tra cứu TikTok</Link> trên web này, không dùng tài khoản của bạn nên không lưu vào “Lịch sử xem hồ sơ” của họ.</> },
  { title: "Phát video theo ý bạn", body: <>Bấm biểu tượng mặt nạ › <b>⚙ Công cụ</b> (hoặc phím tắt <b>Alt+Shift+T</b>, nhấn Esc để đóng) › <b>Phát</b>: tốc độ 0,25–4×, <b>phát nền</b> (chuyển tab / thu nhỏ vẫn phát), tự bật <b>hình trong hình</b> khi rời tab, <b>chụp khung hình</b> ra ảnh PNG, <b>chế độ sạch</b> ẩn chữ và nút trên video, tự dừng khi tab khác phát tiếng, phím ⏭ / ⏮ trên bàn phím hoặc tai nghe để chuyển video.</> },
  { title: "Âm thanh nâng cao", body: <>Tab <b>Âm thanh</b>: bộ cân bằng 10 dải (32 Hz – 16 kHz) với 16 kiểu có sẵn (tăng bass, giọng nói rõ, podcast, đêm khuya, loa laptop…) hoặc tự chỉnh, <b>tăng âm lượng tới 200%</b>, chống vỡ tiếng khi to, âm thanh <b>8D</b>. Xử lý ngay trên máy bạn; bật xong tải lại trang (F5).</> },
  { title: "Thông tin video, tải nhạc / ảnh / phụ đề", body: <>Tab <b>Video</b>: kích thước, khung hình/giây, mã hoá, bitrate, dung lượng, lượt xem / thích / bình luận / chia sẻ / lưu và <b>tỷ lệ tương tác</b>. Tải <b>nhạc MP3</b>, <b>ảnh của bài slideshow</b>, ảnh bìa, <b>phụ đề .srt</b> (nếu video có), chép link.</> },
  { title: "Số liệu kênh, xuất Excel", body: <>Ở trang cá nhân, tab <b>Kênh</b>: tổng và trung vị lượt xem, tương tác trung bình, số bài / tuần, giờ và ngày hay đăng, hashtag hay dùng, video nổi bật (gấp 3 lần trung vị). <b>Xuất CSV</b> (mở bằng Excel / Google Sheets) hoặc JSON, tải 30 video mới nhất một lần.</> },
  { title: "Lọc từ khoá", body: <>Tab <b>Lọc</b>: ẩn video và bình luận có từ bạn không muốn thấy (không phân biệt dấu). Chỉ ẩn trên màn hình, không đếm và không ghi lại.</> },
];

const ERRORS = [
  { q: "Báo lỗi “Không tìm thấy tệp kê khai” / “Manifest file is missing”", a: "Bạn chọn nhầm thư mục: thư mục cần chọn phải có file manifest.json nằm ngay bên trong. Nếu giải nén ra hai thư mục lồng nhau cùng tên, hãy chọn thư mục bên trong." },
  { q: "Không thấy nút “Tải tiện ích đã giải nén”", a: "Chưa bật Chế độ dành cho nhà phát triển (bước 5). Bật xong, hàng nút sẽ hiện ra ngay phía trên danh sách tiện ích." },
  { q: "Xem story mà không hiện thông báo “đã chặn”", a: "Tải lại (F5) tab Instagram / Facebook sau khi cài. Mở biểu tượng mặt nạ, kiểm tra công tắc Story Instagram / Story Facebook và “Thông báo vài giây khi xem story ẩn danh” đang bật. Nếu vẫn không thấy, có thể Meta vừa đổi cách gửi: khi đó đừng coi là ẩn danh, hãy quay lại trang này tải bản mới." },
  { q: "Mở trình duyệt hiện cảnh báo tắt tiện ích ở chế độ nhà phát triển", a: "Một số bản Chrome nhắc mỗi lần mở với tiện ích cài theo cách này. Bấm Giữ lại / đóng thông báo; tiện ích vẫn chạy bình thường." },
  { q: "Bấm “Tải video” trên TikTok báo không tải được", a: "Bấm vào video để mở ở trang riêng (tiktok.com/@kênh/video/…), cho video phát vài giây rồi bấm lại. Bài dạng ảnh (slideshow), video riêng tư hoặc đang phát trực tiếp chưa tải được. Nếu lần nào cũng lỗi, có thể TikTok vừa đổi cách phát: quay lại trang này tải bản mới." },
  { q: "Cập nhật lên bản mới thì trình duyệt hỏi thêm quyền", a: "Bản 1.1 thêm TikTok nên cần quyền trên tiktok.com và quyền Tải xuống (để lưu video). Đó là toàn bộ quyền mới; tiện ích vẫn không đọc mật khẩu, không gửi dữ liệu đi đâu." },
  { q: "Bản mới hỏi thêm quyền trên tiktokcdn.com, tiktokv.com, messenger.com", a: "Bản 1.2 thêm tiktokcdn.com, máy chủ chứa video, nhạc, ảnh, phụ đề của TikTok, để tải nhạc / ảnh / phụ đề, chụp khung hình và chỉnh âm thanh. Bản 1.3 thêm messenger.com để chặn báo “đã xem” tin nhắn, và tiktokv.com để chặn gửi dữ liệu theo dõi của TikTok (chỉ khi bạn bật). Tất cả đều là tên miền của chính Meta / TikTok; tiện ích vẫn không gửi dữ liệu đi đâu." },
  { q: "Bật “Âm thanh nâng cao” thì video bị mất tiếng hoặc không phát", a: "Tải lại trang (F5) sau khi bật. Nếu vẫn lỗi, tắt công tắc này trong biểu tượng mặt nạ rồi F5: video sẽ phát như bình thường. Các tính năng khác (tốc độ, phát nền, tải video…) không cần công tắc này." },
  { q: "Tab Video / Kênh báo chưa có số liệu", a: "Số liệu lấy từ chính dữ liệu trang TikTok đã tải về máy bạn. Cuộn sang video khác rồi quay lại, hoặc ở trang cá nhân hãy cuộn xuống danh sách video để TikTok tải thêm; tiện ích không gọi máy chủ nào khác để lấy." },
  { q: "Messenger / Instagram lỗi, không tải tin mới sau khi cài", a: "Trong biểu tượng mặt nạ, tắt “Chặn tận gốc ở trang tin nhắn” rồi tải lại trang (F5); vẫn lỗi thì tắt công tắc tin nhắn. Cách Meta gửi tin nhắn thay đổi thường xuyên; hãy quay lại trang này tải bản mới." },
  { q: "Bản 1.6 khác gì?", a: "Tin nhắn Messenger, Instagram và Zalo Web không báo “đã xem” được BẬT SẴN (bản cũ phải tự bật nên nhiều người tưởng không chạy). Sửa lỗi Zalo chặn sai đường dẫn, nhận ra yêu cầu “đã xem” story khi Meta chỉ ghi tên ở tiêu đề, đọc kiểu gửi tin nhắn mới của Messenger, chặn cả gói “đã đọc” Instagram gửi từ luồng chạy nền, và chặn tận gốc ở trang tin nhắn. Quyền: thêm “chặn nội dung” (declarativeNetRequest) để chặn Zalo mà không cần đọc trang Zalo." },
  { q: "Bản 1.5 có hỏi thêm quyền không?", a: "Không có quyền bắt buộc mới. Tiện ích chạy thêm trên threads.com (nút tải video, chuột phải ảnh – đều tắt sẵn). Từ bản 1.6, Zalo Web không cần cấp quyền nữa." },
  { q: "Biểu tượng mặt nạ hiện chữ “TẮT”", a: "Diejj134 đang tạm tắt chế độ ẩn danh (có thể bạn lỡ nhấn Alt+Shift+A). Nhấn lại Alt+Shift+A hoặc bật công tắc tổng trong biểu tượng mặt nạ." },
  { q: "Tiện ích bị tắt sau khi khởi động lại máy", a: "Thường do thư mục đã bị xoá hoặc di chuyển. Đặt lại thư mục vào chỗ cố định rồi làm lại bước 6." },
];

const FAQ = [
  { q: "Có xem tin nhắn mà không hiện “đã xem” được không?", a: "Có, bật sẵn từ bản 1.6 cho cuộc trò chuyện thường và nhóm trên messenger.com, facebook.com, instagram.com và Zalo Web. Cuộc trò chuyện mã hoá đầu cuối của Messenger (có ổ khoá): tiện ích làm trang tưởng bạn đang ở tab khác nên không đánh dấu đã đọc; muốn chắc chắn tuyệt đối thì bật thêm “tắt ‘Đã xem’ gốc của tài khoản” – giống tự tắt trong cài đặt Messenger (khi đó bạn cũng không thấy người khác đã xem; muốn bật lại: Messenger › Cài đặt › Quyền riêng tư › Thông báo đã đọc). Bạn trả lời tin nhắn thì người kia vẫn biết bạn đã đọc. Phần tin nhắn chạy âm thầm, không hiện thông báo; thông báo vài giây chỉ hiện khi bạn xem story." },
  { q: "Tiện ích có miễn phí không?", a: "Có, hoàn toàn miễn phí. Không có quảng cáo, không cần tài khoản, không có bản trả phí." },
  { q: "Có dùng được trên điện thoại không?", a: "Không. Ứng dụng Instagram / Facebook trên điện thoại không cài được tiện ích. Hãy xem story trên trình duyệt máy tính (instagram.com, facebook.com) khi đã cài tiện ích." },
  { q: "Người đăng story có biết mình xem không?", a: "Khi tiện ích đang bật và hiện thông báo “đã chặn”, yêu cầu báo “đã xem” của bạn không được gửi đi, nên tên bạn không có trong danh sách người xem. Nhưng nếu bạn thả cảm xúc, trả lời hoặc nhắn tin từ story thì người đăng vẫn thấy." },
  { q: "Tiện ích có đọc mật khẩu hay tin nhắn của tôi không?", a: "Không. Tiện ích chỉ chạy trên instagram.com, facebook.com và tiktok.com, chỉ chặn đúng yêu cầu báo “đã xem”, chỉ nhớ cài đặt bật / tắt của bạn. Không đếm, không ghi lịch sử xem, thời gian xem hay đã chặn gì; không gửi dữ liệu đi đâu và không có máy chủ." },
  { q: "TikTok có giấu được việc mình xem hồ sơ không?", a: "Tiện ích chặn được báo đã xem story TikTok, nhưng chưa chặn được “Lịch sử xem hồ sơ”. Cách chắc chắn: bấm nút “Xem ẩn danh” để xem hồ sơ trên web này (không dùng tài khoản của bạn), hoặc tắt trong ứng dụng TikTok: Hồ sơ → ☰ → Cài đặt và quyền riêng tư → Quyền riêng tư → Lượt xem hồ sơ (khi tắt, bạn cũng không xem được ai đã xem mình)." },
  { q: "Video tải về có logo TikTok không? Có được dùng lại không?", a: "Không có logo: đó là bản gốc trình phát web dùng. Video vẫn thuộc bản quyền của người đăng: chỉ tải để xem lại cho riêng mình, muốn đăng lại hay dùng thương mại thì phải xin phép." },
  { q: "Vì sao không có trên Chrome Web Store?", a: "Đăng lên cửa hàng của Google phải trả phí, mà web này giữ nguyên tắc 0 đồng. Vì vậy tiện ích được phát hành trực tiếp tại trang này, kèm mã nguồn trong file tải về để ai cũng xem được." },
  { q: "Cập nhật bản mới thế nào?", a: "Tải file mới từ trang này, giải nén và chép đè vào thư mục cũ, rồi vào trang quản lý tiện ích bấm nút tải lại (mũi tên vòng) trên thẻ Diejj134. Cài đặt vẫn giữ nguyên." },
  { q: "Gỡ tiện ích thế nào?", a: "Vào trang quản lý tiện ích, bấm Xoá (Remove) trên thẻ Diejj134, rồi xoá thư mục an-danh-trongdai nếu muốn." },
];

// App Android: trình duyệt riêng, dùng đúng hook.js của tiện ích. Ghi rõ Beta + giới hạn (không hứa điều chưa kiểm chứng).
const ANDROID_STEPS = [
  { title: "Tải file APK", body: <>Mở trang này bằng <b>Chrome trên điện thoại</b> rồi bấm <b>Tải app Android</b>. Nếu Chrome hỏi “File này có thể gây hại”, bấm <b>Vẫn tải xuống</b>. Cảnh báo này hiện với mọi file APK không tải từ Google Play.</> },
  { title: "Mở file vừa tải", body: <>Bấm <b>Mở</b> ở thông báo tải xong. Nếu lỡ tắt thông báo, mở ứng dụng <b>Files</b> (Tệp) › <b>Tải xuống</b> rồi bấm vào file.</> },
  { title: "Cho phép cài từ nguồn này", body: <>Lần đầu, Android báo không cho cài ứng dụng không rõ nguồn gốc. Bấm <b>Cài đặt</b> › bật <b>Cho phép từ nguồn này</b> (cho Chrome hoặc Files) › bấm quay lại. Chỉ cần làm một lần.</> },
  { title: "Cài đặt", body: <>Bấm <b>Cài đặt</b>. Nếu <b>Google Play Protect</b> báo “Ứng dụng chưa được xác minh” hay “Không an toàn”, bấm <b>Thông tin chi tiết</b> › <b>Vẫn cài đặt</b>. Play Protect cảnh báo vì app không có trên Google Play. App chỉ xin đúng một quyền là <b>Internet</b>.</> },
  { title: "Đăng nhập trong app", body: <>Mở app <b>Diejj134</b>, chọn <b>Instagram</b>, <b>Facebook</b> hoặc <b>TikTok</b> ở thanh dưới cùng rồi đăng nhập như trên web. Lần đầu, Meta có thể coi đây là thiết bị mới và gửi mã xác minh qua email hoặc số điện thoại.</> },
  { title: "Thử", body: <>Mở một story: cuối màn hình hiện <b>“🕵️ Diejj134: đã chặn báo “đã xem” story…”</b> trong vài giây. Nút <b>⚙</b> ở góc dưới để bật / tắt từng loại, <b>tạm tắt</b> toàn bộ, hoặc <b>Đăng xuất & xoá</b> sạch dữ liệu duyệt.</> },
];

const ANDROID_FAQ = [
  { q: "App Android khác tiện ích máy tính thế nào?", a: "App là trình duyệt riêng mở Instagram, Facebook, TikTok bản web (giao diện giống khi mở bằng Chrome trên điện thoại) và dùng đúng bộ chặn của tiện ích: story không báo “đã xem”, tin nhắn không báo “đã xem” (bật sẵn từ bản 1.1), hỏi lại trước khi thả cảm xúc, link sạch, chặn theo dõi (Beta). Chưa có tải video TikTok và bảng ⚙ Công cụ TikTok." },
  { q: "Có ẩn danh được trong app Instagram / Facebook / TikTok chính thức không?", a: "Không. Android không cho ứng dụng khác can thiệp vào app chính thức, nên chỉ những gì bạn xem trong app Diejj134 mới được ẩn. Vì vậy, link nào đòi mở app chính thức sẽ bị chặn lại để bạn không lỡ tay mất ẩn danh." },
  { q: "Đăng nhập trong app có an toàn không?", a: "Bạn đăng nhập thẳng vào trang của Instagram, Facebook, TikTok bên trong app, giống đăng nhập bằng trình duyệt. App không đọc mật khẩu, không có máy chủ, không gửi gì đi đâu. App không đếm, không ghi lịch sử xem, chỉ nhớ cài đặt bật / tắt. Muốn xoá hết, bấm ⚙ › Đăng xuất & xoá." },
  { q: "Không đăng nhập được, hoặc Meta bắt xác minh liên tục", a: "Meta đôi khi hạn chế đăng nhập trong app không phải của họ. Thử xác minh bằng mã gửi về email / điện thoại, hoặc đăng nhập lại sau vài giờ. Nếu bị chặn hẳn, hãy dùng tiện ích trên máy tính và báo lỗi để mình sửa." },
  { q: "Máy báo “Ứng dụng bị chặn” hoặc không cho cài", a: "Một số máy (máy công ty, máy cho trẻ em, hoặc khi Google siết cài app ngoài Play) không cho cài APK. Kiểm tra đã bật “Cho phép từ nguồn này” ở bước 3. Nếu vẫn bị chặn thì máy đó chưa cài được, hãy dùng tiện ích trên máy tính." },
  { q: "Cập nhật app thế nào?", a: "Tải file APK mới từ trang này và cài đè lên bản cũ, không cần gỡ. Mọi bản đều ký cùng một khoá nên vẫn giữ đăng nhập và cài đặt. Nếu máy báo “xung đột gói”, có thể bạn đang có bản không tải từ trang này: gỡ bản đó rồi cài lại." },
];

const HOST_NAME = (h) => h.replace(/^https:\/\/\*\./, "").replace(/\/\*$/, "");
// Giai thich tung quyen (doc tu manifest.json -> them quyen moi ma quen giai thich thi hien ten goc, khong giau)
const PERM_TEXT = {
  storage: "Lưu trữ: chỉ nhớ cài đặt bật / tắt của bạn; không lưu bộ đếm, lịch sử hay thời gian xem",
  downloads: "Tải xuống: lưu video TikTok / Threads bạn bấm tải vào thư mục Tải xuống",
  declarativeNetRequestWithHostAccess: "Sửa tiêu đề yêu cầu: chỉ thêm “Referer: tiktok.com” khi tải video TikTok (máy chủ video bắt buộc) và cho trang TikTok đọc được file video / phụ đề của chính TikTok (để chụp khung hình, chỉnh âm thanh, đổi phụ đề)",
  declarativeNetRequest: "Chặn nội dung: nhờ trình duyệt chặn đúng các yêu cầu báo “đã xem” / “đang soạn tin” / “đã nhận” của Zalo Web và địa chỉ theo dõi (khi bạn bật); không cần, và không có, quyền đọc trang Zalo",
};

export default function AnDanhPage() {
  const ld = [
    {
      "@context": "https://schema.org", "@type": "SoftwareApplication", name: manifest.name, softwareVersion: manifest.version,
      applicationCategory: "BrowserApplication",
      featureList: ["Xem story Instagram ẩn danh", "Xem story Facebook ẩn danh", "Xem story TikTok ẩn danh", "Tải video TikTok không logo", "Tốc độ phát 0,25–4×, phát nền, hình trong hình", "Bộ cân bằng 10 dải, tăng âm lượng 200%, 8D", "Thông tin video, tải nhạc / ảnh / phụ đề", "Số liệu kênh TikTok, xuất CSV", "Lọc từ khoá", "Không lưu dấu vết (không đếm, không lịch sử)", "Tin nhắn Messenger / Instagram không báo đã xem, đang nhập", "Zalo Web không báo đã xem, ẩn đang soạn tin", "Ẩn quảng cáo, bài gợi ý Facebook", "Không tự tải lại News Feed", "Chuột phải, phóng to ảnh Instagram", "Tải video Threads", "Hỏi lại trước khi thả cảm xúc story", "Link sạch, bỏ mã theo dõi", "Chặn theo dõi hành vi"], operatingSystem: "Windows, macOS, Linux (Chrome, Cốc Cốc, Edge, Brave, Opera)",
      description: DESCRIPTION, url: `${SITE_URL}${PATH}`, downloadUrl: `${SITE_URL}${DOWNLOAD}`, inLanguage: "vi",
      offers: { "@type": "Offer", price: "0", priceCurrency: "VND" },
    },
    faqLd([...FAQ, ...ERRORS, ...ANDROID_FAQ]),
  ];
  const apk = apkRelease();
  if (apk) {
    ld.splice(1, 0, {
      "@context": "https://schema.org", "@type": "SoftwareApplication", name: "Diejj134 cho Android", softwareVersion: apk.version,
      applicationCategory: "BrowserApplication", operatingSystem: "Android 7 trở lên", url: `${SITE_URL}${PATH}#android`,
      downloadUrl: `${SITE_URL}${apk.url}`, inLanguage: "vi", offers: { "@type": "Offer", price: "0", priceCurrency: "VND" },
    });
  }
  return (
    <CinemaShell kicker={`${SITE_NAME} · Tiện ích trình duyệt`} title="Xem story ẩn danh" serif>
      <JsonLd data={ld} />

      <div className="max-w-3xl">
        <p className="text-lg leading-relaxed text-stone-300">
          Tiện ích <b className="text-stone-100">Diejj134</b> giúp bạn xem story Instagram, Facebook và TikTok trên máy tính <b className="text-stone-100">mà người đăng không thấy tên bạn</b> trong danh sách người xem, và <b className="text-stone-100">tải video TikTok 1 chạm, không logo</b>. Miễn phí, không cần tài khoản, không thu thập dữ liệu.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <a href={DOWNLOAD} download className={buttonClass({ variant: "primary" })} data-testid="an-danh-download">
            <Download className="size-4" aria-hidden="true" /> Tải tiện ích (.zip)
          </a>
          <span className="font-mono text-xs text-stone-400">Phiên bản {manifest.version} · Chrome, Cốc Cốc, Edge, Brave, Opera trên máy tính</span>
        </div>
        <p className="mt-3 text-sm text-stone-400">
          Dùng điện thoại Android? <a href="#android" className="text-accent-300 underline underline-offset-4">{apk ? "Tải app Diejj134 cho Android (Beta)" : "Xem app Diejj134 cho Android (Beta)"}</a>.
        </p>
      </div>

      <section className="mt-12" aria-labelledby="cach-h">
        <h2 id="cach-h" className={H2}>Hoạt động thế nào</h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className={CARD}>
            <h3 className="flex items-center gap-2 font-medium text-stone-100"><EyeOff className="size-4" aria-hidden="true" /> Chặn đúng một việc</h3>
            <p className="mt-1 text-sm leading-relaxed text-stone-300">Mỗi lần bạn xem story, trang Instagram / Facebook gửi thêm một yêu cầu riêng lên máy chủ để báo “tài khoản này đã xem”. Tiện ích giữ lại đúng yêu cầu đó và không cho gửi đi. Story vẫn tải và xem bình thường, các phần khác của trang không bị ảnh hưởng.</p>
          </div>
          <div className={CARD}>
            <h3 className="flex items-center gap-2 font-medium text-stone-100"><ShieldCheck className="size-4" aria-hidden="true" /> Quyền tối thiểu</h3>
            <p className="mt-1 text-sm leading-relaxed text-stone-300">
              Chỉ chạy trên {manifest.host_permissions.map(HOST_NAME).join(", ")}. Không đọc cookie hay mật khẩu, không có máy chủ, không gửi dữ liệu đi đâu. Mã nguồn nằm sẵn trong file tải về, mở bằng Notepad là đọc được. Các quyền xin thêm:
            </p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-stone-300 marker:text-stone-500">
              {manifest.permissions.map((p) => <li key={p}>{PERM_TEXT[p] || p}</li>)}
            </ul>
          </div>
        </div>
        <ul className="mt-4 max-w-3xl list-disc space-y-2 pl-5 text-sm leading-relaxed text-stone-300 marker:text-stone-500">
          <li><b className="text-stone-100">Làm được:</b> xem story Instagram, Facebook, TikTok mà không gửi báo “đã xem”; xem tin nhắn Messenger, Instagram, Zalo Web không báo “đã xem” (bật sẵn; cả chat mã hoá đầu cuối của Messenger); ẩn quảng cáo, bài gợi ý Facebook; chuột phải, phóng to ảnh; tải video Threads; hỏi lại trước khi lỡ thả cảm xúc story; link sạch; tạm tắt bằng 1 phím; tải video TikTok không logo; mở hồ sơ TikTok ở chế độ xem ẩn danh trên web; bộ công cụ TikTok (tốc độ, phát nền, âm thanh, thông tin video, số liệu kênh, lọc từ khoá); có công tắc riêng cho từng loại; không lưu dấu vết – không đếm, không ghi lịch sử hay thời gian xem.</li>
          <li><b className="text-stone-100">Không làm được:</b> ẩn tên khi bạn thả cảm xúc, trả lời hay nhắn tin từ story; ẩn “Lịch sử xem hồ sơ” TikTok khi bạn mở hồ sơ bằng tài khoản của mình; chạy trên ứng dụng điện thoại; xem nội dung riêng tư mà bạn chưa được theo dõi.</li>
          <li><b className="text-stone-100">Cần biết:</b> Meta và TikTok có thể đổi cách gửi bất cứ lúc nào. Hãy coi thông báo “đã chặn” là dấu hiệu đang ẩn danh; không thấy thông báo thì đừng tin là ẩn danh, và quay lại đây tải bản mới.</li>
        </ul>
      </section>

      <section className="mt-12" aria-labelledby="bao-ve-h">
        <h2 id="bao-ve-h" className={H2}>Tin nhắn và bảo vệ thêm</h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {PRIVACY.map((t) => (
            <div key={t.title} className={CARD}>
              <h3 className="flex items-center gap-2 font-medium text-stone-100"><Lock className="size-4 shrink-0" aria-hidden="true" /> {t.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-stone-300">{t.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-12" aria-labelledby="tiktok-h">
        <h2 id="tiktok-h" className={H2}>Trên TikTok</h2>
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {TIKTOK.map((t) => (
            <div key={t.title} className={CARD}>
              <h3 className="flex items-center gap-2 font-medium text-stone-100"><Video className="size-4 shrink-0" aria-hidden="true" /> {t.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-stone-300">{t.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-12" aria-labelledby="cai-h">
        <h2 id="cai-h" className={H2}>Hướng dẫn cài đặt từng bước</h2>
        <p className="mt-2 max-w-3xl text-sm text-stone-400">Mất khoảng 2 phút. Làm trên máy tính, bằng Chrome, Cốc Cốc, Edge, Brave hoặc Opera.</p>
        <ol className="mt-5 max-w-3xl space-y-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-3">
              <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full border border-white/15 font-mono text-sm text-stone-100">{i + 1}</span>
              <div className="min-w-0">
                <h3 className="font-medium text-stone-100">{s.title}</h3>
                <p className="mt-0.5 text-sm leading-relaxed text-stone-300">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-6 max-w-3xl overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full min-w-[560px] text-left text-sm">
            <caption className="sr-only">Địa chỉ trang tiện ích và tên nút theo trình duyệt</caption>
            <thead className="bg-white/[0.04] text-xs uppercase tracking-wider text-stone-400">
              <tr><th scope="col" className="px-3 py-2">Trình duyệt</th><th scope="col" className="px-3 py-2">Dán vào ô địa chỉ (bước 4)</th><th scope="col" className="px-3 py-2">Công tắc (bước 5)</th><th scope="col" className="px-3 py-2">Nút (bước 6)</th></tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-stone-300">
              {BROWSERS.map((b) => (
                <tr key={b.name}>
                  <th scope="row" className="px-3 py-2 font-medium text-stone-100">{b.name}</th>
                  <td className="px-3 py-2"><CopyText text={b.url} label={`địa chỉ ${b.name}`} /></td>
                  <td className="px-3 py-2">{b.dev}</td>
                  <td className="px-3 py-2">{b.load}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 max-w-3xl text-xs text-stone-500">Tên nút có thể hơi khác tuỳ phiên bản và ngôn ngữ của trình duyệt. Firefox và Safari hiện chưa hỗ trợ.</p>
      </section>

      <section id="android" className="mt-12 scroll-mt-20" aria-labelledby="android-h">
        <h2 id="android-h" className={H2}>App Android (Beta)</h2>
        <div className="mt-3 max-w-3xl">
          <p className="text-sm leading-relaxed text-stone-300">
            Trên điện thoại, cài app <b className="text-stone-100">Diejj134</b>: một trình duyệt riêng để mở Instagram, Facebook, TikTok, dùng <b className="text-stone-100">đúng bộ chặn của tiện ích máy tính</b>. Xem story không báo “đã xem”, đăng nhập ngay trong app. Không đếm, không lưu lịch sử, không gửi dữ liệu đi đâu.
          </p>
          {apk ? (
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <a href={apk.url} download className={buttonClass({ variant: "primary" })} data-testid="an-danh-apk">
                <Smartphone className="size-4" aria-hidden="true" /> Tải app Android (.apk)
              </a>
              <span className="font-mono text-xs text-stone-400">Phiên bản {apk.version}{apk.bytes ? ` · ${formatBytes(apk.bytes)}` : ""} · Android 7 trở lên</span>
            </div>
          ) : (
            <p className={`${CARD} mt-5 text-sm text-stone-300`} data-testid="an-danh-apk-pending">
              Bản Android {APK_VERSION} đang được chuẩn bị phát hành. Quay lại trang này sau ít hôm. Trong lúc chờ, bạn dùng tiện ích trên máy tính ở trên.
            </p>
          )}
          <p className="mt-3 text-xs leading-relaxed text-stone-500">
            Không có trên Google Play (đăng lên phải trả phí, web này giữ nguyên tắc 0 đồng), nên bạn tải file APK từ trang này. Beta: chưa thử trên nhiều dòng máy, Meta có thể bắt xác minh khi đăng nhập. Gặp lỗi thì báo lại để mình sửa.
          </p>
        </div>

        <ol className="mt-6 max-w-3xl space-y-4">
          {ANDROID_STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-3">
              <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full border border-white/15 font-mono text-sm text-stone-100">{i + 1}</span>
              <div className="min-w-0">
                <h3 className="font-medium text-stone-100">{s.title}</h3>
                <p className="mt-0.5 text-sm leading-relaxed text-stone-300">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>

        {apk ? (
          <details className={`${CARD} mt-6 max-w-3xl text-xs text-stone-400`}>
            <summary className="cursor-pointer text-sm text-stone-300">Kiểm tra file (dành cho người rành kỹ thuật)</summary>
            <p className="mt-2">SHA-256 của file APK:</p>
            <p className="mt-1 break-all font-mono text-stone-300">{apk.sha256}</p>
            {apk.cert ? (
              <>
                <p className="mt-3">Chứng chỉ ký (SHA-256), bản nào cũng giống nhau:</p>
                <p className="mt-1 break-all font-mono text-stone-300">{colonHex(apk.cert)}</p>
              </>
            ) : null}
          </details>
        ) : null}

        <div className="mt-6 max-w-3xl">
          <Faq items={ANDROID_FAQ} />
        </div>
      </section>

      <section className="mt-12" aria-labelledby="loi-h">
        <h2 id="loi-h" className={H2}>Gặp lỗi khi cài</h2>
        <Faq items={ERRORS} />
      </section>

      <section className="mt-12" aria-labelledby="faq-h">
        <h2 id="faq-h" className={H2}>Câu hỏi thường gặp</h2>
        <Faq items={FAQ} />
      </section>

      <section className="mt-12 max-w-3xl" aria-labelledby="lienquan-h">
        <h2 id="lienquan-h" className={H2}>Tiện ích liên quan</h2>
        <p className="mt-3 text-sm leading-relaxed text-stone-300">
          Muốn xem hồ sơ, video, Reels, bình luận của tài khoản TikTok / Instagram công khai mà không cần đăng nhập? Dùng{" "}
          <Link href="/mang-xa-hoi" prefetch={false} className="text-accent-300 underline underline-offset-4">Tra cứu TikTok, Instagram</Link>.
        </p>
        <p className="mt-6 text-xs leading-relaxed text-stone-500">
          Tiện ích độc lập, không liên kết với Meta (Instagram, Facebook) hay TikTok. Chỉ dùng cho tài khoản của chính bạn và tôn trọng quyền riêng tư của người khác.
        </p>
      </section>
    </CinemaShell>
  );
}
