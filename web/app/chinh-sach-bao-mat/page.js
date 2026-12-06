// Chinh sach bao mat (server component tinh). Noi dung bam theo du lieu he thong THAT SU luu
// (xem lib/members.js, lib/payments.js, lib/cloud-phone.js, middleware.ts) - sua code thu thap du lieu thi sua ca trang nay.
import { LEGAL_UPDATED, legalContact, serviceFacts } from "@/lib/legal";
import { pageMeta } from "@/lib/seo";
import { B, Bullets, ContactLine, LegalDoc } from "../_components/LegalDoc";

export const metadata = pageMeta({
  title: "Chính sách bảo mật",
  description: "Nguyễn Trọng Đại thu thập dữ liệu gì, dùng để làm gì, lưu ở đâu, bao lâu và cách bạn yêu cầu xem, sửa, xoá dữ liệu cá nhân – kể cả khi dùng Cloud Phone.",
  path: "/chinh-sach-bao-mat",
});

const Code = ({ children }) => <code className="rounded bg-white/[0.06] px-1 font-mono text-sm text-accent-200">{children}</code>;

export default function PrivacyPage() {
  const [contact, facts] = [legalContact(), serviceFacts()];
  const sections = [
    {
      id: "pham-vi", title: "Phạm vi",
      body: (
        <p>
          Chính sách này áp dụng cho website Nguyễn Trọng Đại (bao gồm các tiện ích Huyền học, AI Viết, Ghi chú, Giá vàng · Tỷ giá, Rạp phim, Kho dữ liệu, Trạm Game, Cloud Phone và các ứng dụng khác trên
          sảnh) và bot Telegram đi kèm. Chúng tôi xử lý dữ liệu cá nhân theo pháp luật Việt Nam, bao gồm Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân.
        </p>
      ),
    },
    {
      id: "thu-thap", title: "Dữ liệu chúng tôi thu thập",
      body: (
        <>
          <p><B>Khi bạn chỉ xem website (không đăng nhập):</B> không cần tài khoản, chúng tôi không hỏi tên, email hay số điện thoại.</p>
          <Bullets items={[
            <>Địa chỉ IP: dùng tạm để chống spam (giới hạn số lượt truy cập mỗi phút) và trong nhật ký kỹ thuật của nhà cung cấp hosting.</>,
            <>Phim, bookmark, ghi chú, lịch sử máy tính, giao diện bạn chọn, ngày sinh bạn nhập ở Tử vi, việc cần làm và thống kê Pomodoro: <B>chỉ lưu trên trình duyệt của bạn</B> (localStorage / IndexedDB), không gửi lên máy chủ.</>,
            <>Khi bạn bấm <B>Luận giải bằng AI</B> ở Tarot hoặc Kinh Dịch: câu hỏi bạn gõ và tên các lá bài / quẻ đã gieo được gửi tới nhà cung cấp AI để tạo câu trả lời (không kèm ngày sinh hay tài khoản). Chúng tôi không lưu câu hỏi hay câu trả lời trên máy chủ; chỉ lưu số lượt đã dùng trong ngày (theo tài khoản, hoặc mã trình duyệt và địa chỉ IP đã băm một chiều với khách), tự xoá sau 1 ngày.</>,
          ]} />
          <p><B>Khi bạn đăng nhập bằng Telegram:</B></p>
          <Bullets items={[
            <>Telegram ID và username công khai của bạn (Telegram gửi khi bạn bấm Start trong bot). Chúng tôi <B>không</B> nhận số điện thoại, mật khẩu hay danh bạ Telegram.</>,
            <>Gói dịch vụ (Free / VIP) và ngày hết hạn VIP.</>,
          ]} />
          <p><B>Khi bạn mua VIP:</B></p>
          <Bullets items={[
            <>Yêu cầu thanh toán: số tiền, nội dung chuyển khoản (dạng <Code>NAPVIP_…</Code>), thời điểm tạo / duyệt, địa chỉ IP lúc tạo mã.</>,
            <>Bạn chuyển khoản bằng app ngân hàng của bạn. Chúng tôi <B>không</B> nhận và không lưu số thẻ, mật khẩu hay mã OTP ngân hàng. Admin chỉ thấy giao dịch đến (số tiền, nội dung, tên người chuyển) trong sao kê ngân hàng để đối soát.</>,
          ]} />
          <p><B>Khi bạn dùng Cloud Phone (VIP):</B></p>
          <Bullets items={[
            <>Nhật ký phiên: mã máy, chủ phiên, thời điểm bật / tắt, lý do tắt và nhịp kết nối (để tính hạn mức {facts.daily} phiên / ngày, tối đa {facts.minutes} phút / phiên và tự tắt máy bị bỏ quên).</>,
            <>Những gì bạn làm <B>bên trong</B> máy Android (app cài, tài khoản đăng nhập, file) nằm trên máy ảo, không được chúng tôi thu thập riêng. Máy VIP bị <B>xoá hoàn toàn</B> khi kết thúc phiên.</>,
          ]} />
          <p><B>Khi bạn dùng Sao lưu Cloud (VIP):</B> bản sao dữ liệu trong Kho dữ liệu (phim, kênh, bookmark, lịch sử) mà bạn chủ động bấm Sao lưu / đồng bộ.</p>
        </>
      ),
    },
    {
      id: "muc-dich", title: "Mục đích sử dụng",
      body: (
        <Bullets items={[
          "Cung cấp dịch vụ: đăng nhập, kích hoạt và gia hạn VIP, mở máy Cloud Phone, đồng bộ dữ liệu.",
          "Đối soát thanh toán và gửi xác nhận qua Telegram.",
          "Bảo mật: chống spam, chống gian lận, phát hiện truy cập trái phép, điều tra sự cố.",
          "Hỗ trợ khi bạn liên hệ.",
          <>Chúng tôi <B>không</B> bán dữ liệu, <B>không</B> dùng dữ liệu để quảng cáo nhắm mục tiêu và <B>không</B> dùng cookie theo dõi hay công cụ phân tích của bên thứ ba.</>,
        ]} />
      ),
    },
    {
      id: "cookie", title: "Cookie",
      body: (
        <>
          <p>Website chỉ dùng cookie cần thiết để hoạt động:</p>
          <Bullets items={[
            <><Code>atf_session</Code>: giữ phiên đăng nhập (tối đa 7 ngày, chỉ máy chủ đọc được, có chữ ký chống giả mạo).</>,
            <><Code>atf_csrf</Code>: chống tấn công giả mạo yêu cầu (CSRF).</>,
            <><Code>atf_theme2</Code>: nhớ giao diện bạn chọn.</>,
            <><Code>atf_onb</Code>: nhớ bạn đã xem hướng dẫn lần đầu.</>,
            <><Code>atf_tid</Code>: mã ngẫu nhiên của trình duyệt để đếm lượt luận giải Tarot / Kinh Dịch bằng AI miễn phí mỗi ngày (không gắn với danh tính).</>,
          ]} />
          <p>Không có cookie quảng cáo. Khi bạn bấm vào link mua hàng ở Góc Deal, Shopee có thể đặt cookie riêng của họ (xem mục Liên kết tiếp thị trong Điều khoản).</p>
        </>
      ),
    },
    {
      id: "chia-se", title: "Bên thứ ba xử lý dữ liệu",
      body: (
        <>
          <p>Để vận hành, dữ liệu được xử lý bởi các nhà cung cấp hạ tầng sau (có thể đặt máy chủ ngoài Việt Nam):</p>
          <Bullets items={[
            <><B>Vercel</B> (Mỹ / toàn cầu): lưu trữ website, nhật ký truy cập kỹ thuật.</>,
            <><B>Turso</B> (máy chủ Tokyo, Nhật Bản): cơ sở dữ liệu tài khoản, thanh toán, nhật ký phiên Cloud Phone, bản sao lưu VIP.</>,
            <><B>Upstash</B> (Singapore): bộ đếm giới hạn truy cập theo IP, tự hết hạn sau khoảng 1 phút.</>,
            <><B>InstaBox</B>: chạy máy Android của Cloud Phone. Màn hình máy được truyền trực tiếp tới trình duyệt của bạn.</>,
            <><B>Telegram</B>: đăng nhập, thông báo thanh toán, hỗ trợ.</>,
            <><B>Google Gemini / OpenRouter</B>: tạo luận giải Tarot bằng AI và câu trích dẫn mỗi ngày – chỉ nhận nội dung câu hỏi và các lá bài.</>,
            <><B>TMDB, YouTube, VietQR</B> và các nguồn video bạn tự dán link: trình duyệt của bạn tải ảnh / video trực tiếp từ họ nên họ nhìn thấy IP của bạn.</>,
          ]} />
          <p>Chúng tôi chỉ cung cấp dữ liệu cho cơ quan nhà nước khi có yêu cầu hợp lệ theo quy định pháp luật.</p>
        </>
      ),
    },
    {
      id: "luu-tru", title: "Lưu trữ và thời gian giữ",
      body: (
        <Bullets items={[
          "Dữ liệu trên trình duyệt: do bạn kiểm soát – xoá bằng “Xoá dữ liệu trang web” (Clear site data) trong cài đặt trình duyệt.",
          "Mã OTP và link đăng nhập: hết hạn sau vài phút, chỉ dùng một lần.",
          "Tài khoản, yêu cầu thanh toán, nhật ký phiên Cloud Phone: giữ trong thời gian tài khoản còn hoạt động; xoá khi bạn yêu cầu, trừ thông tin giao dịch cần giữ để đối soát hoặc theo nghĩa vụ pháp luật.",
          "Máy Cloud Phone của VIP: xoá cùng toàn bộ dữ liệu bên trong khi hết phiên, hết giờ hoặc khi bạn đóng tab quá lâu.",
          "Bộ đếm chống spam theo IP: tự xoá sau khoảng 1 phút.",
        ]} />
      ),
    },
    {
      id: "bao-mat", title: "Bảo mật",
      body: (
        <Bullets items={[
          "Toàn bộ kết nối dùng HTTPS (HSTS). Cookie phiên đặt HttpOnly, Secure, SameSite=Strict.",
          "Khoá API và mật khẩu dịch vụ chỉ nằm ở máy chủ, không bao giờ gửi xuống trình duyệt (được kiểm tra tự động mỗi lần cập nhật).",
          "Chính sách bảo mật nội dung (CSP) chặn script lạ, giới hạn số yêu cầu mỗi phút để chống dò quét.",
          <>Không hệ thống nào an toàn tuyệt đối. Vì máy Cloud Phone chạy trên hạ tầng bên thứ ba, <B>đừng đăng nhập ngân hàng, ví điện tử hay tài khoản quan trọng trên Cloud Phone</B>.</>,
        ]} />
      ),
    },
    {
      id: "quyen", title: "Quyền của bạn",
      body: (
        <>
          <p>Bạn có quyền được biết, xem, sửa, yêu cầu xoá dữ liệu, rút lại sự đồng ý và phản đối việc xử lý dữ liệu cá nhân của mình.</p>
          <p>Để thực hiện, <ContactLine contact={contact} />. Chúng tôi phản hồi trong vòng 72 giờ và có thể hỏi thêm để xác minh bạn là chủ tài khoản.</p>
          <p>Bạn cũng có thể tự đăng xuất mọi thiết bị trong trang Bảng giá VIP và xoá dữ liệu cục bộ bất cứ lúc nào.</p>
        </>
      ),
    },
    {
      id: "tre-em", title: "Trẻ em",
      body: <p>Dịch vụ không dành cho người dưới 16 tuổi nếu chưa có sự đồng ý của cha mẹ hoặc người giám hộ. Nếu phát hiện dữ liệu của trẻ em được cung cấp khi chưa có đồng ý, chúng tôi sẽ xoá khi được thông báo.</p>,
    },
    {
      id: "thay-doi", title: "Thay đổi chính sách",
      body: <p>Khi chính sách thay đổi, ngày “Cập nhật lần cuối” ở đầu trang sẽ được đổi. Với thay đổi quan trọng ảnh hưởng tới quyền của bạn, chúng tôi sẽ thông báo trên website hoặc qua bot Telegram trước khi áp dụng.</p>,
    },
  ];
  return (
    <LegalDoc
      kicker="Nguyễn Trọng Đại · Pháp lý"
      title="Chính sách bảo mật"
      updated={LEGAL_UPDATED}
      intro={<p>Tóm tắt: dùng website không cần tài khoản; dữ liệu cá nhân của bạn phần lớn nằm ngay trên trình duyệt. Khi đăng nhập, chúng tôi chỉ lưu Telegram ID, username và thông tin gói VIP. Chúng tôi không bán dữ liệu và không chạy quảng cáo theo dõi.</p>}
      sections={sections}
      related={{ href: "/dieu-khoan", label: "Điều khoản sử dụng" }}
    />
  );
}
