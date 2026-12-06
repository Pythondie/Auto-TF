// Dieu khoan su dung (server component tinh). Gia / so ngay VIP va han muc Cloud Phone doc tu cau hinh dang chay.
import { LEGAL_UPDATED, legalContact, serviceFacts, vnd } from "@/lib/legal";
import { pageMeta } from "@/lib/seo";
import { B, Bullets, ContactLine, LegalDoc } from "../_components/LegalDoc";

export const metadata = pageMeta({
  title: "Điều khoản sử dụng",
  description: "Điều khoản dùng Website của Trọng Đại: các tiện ích miễn phí, tính năng AI, Cloud Phone Android, gói VIP thanh toán VietQR, chính sách hoàn tiền, hành vi bị cấm, nội dung video và giới hạn trách nhiệm.",
  path: "/dieu-khoan",
});

export default function TermsPage() {
  const [contact, f] = [legalContact(), serviceFacts()];
  const sections = [
    {
      id: "chap-nhan", title: "Chấp nhận điều khoản",
      body: <p>Khi truy cập hoặc dùng Website của Trọng Đại (website và bot Telegram), bạn đồng ý với các điều khoản này và <a href="/chinh-sach-bao-mat" className="text-accent-200 underline underline-offset-4">Chính sách bảo mật</a>. Nếu không đồng ý, vui lòng ngừng sử dụng.</p>,
    },
    {
      id: "dich-vu", title: "Dịch vụ",
      body: (
        <>
          <p>Website của Trọng Đại là một trang web đa tiện ích chạy trong trình duyệt: Tử vi, Tarot, Kinh Dịch, xem ngày tốt, hợp tuổi, giải mộng, AI viết, ghi chú, Pomodoro, giá vàng, tỷ giá, đổi đơn vị, Rạp phim, Trạm Game, Kho dữ liệu, Góc Deal… và <B>Cloud Phone</B> (máy Android chạy trên đám mây, dành cho VIP).</p>
          <p>Phần lớn tính năng dùng miễn phí, không cần tài khoản. Cloud Phone, sao lưu Cloud và một số tính năng nâng cao dành cho gói VIP.</p>
        </>
      ),
    },
    {
      id: "tai-khoan", title: "Tài khoản",
      body: (
        <Bullets items={[
          "Đăng nhập bằng tài khoản Telegram của bạn. Bạn chịu trách nhiệm giữ an toàn tài khoản Telegram và thiết bị đã đăng nhập.",
          "Mỗi tài khoản dành cho một người. Không chia sẻ, bán lại hay cho thuê tài khoản VIP.",
          "Nếu nghi ngờ bị lộ phiên đăng nhập, hãy dùng “Đăng xuất mọi thiết bị” trong trang Bảng giá VIP.",
        ]} />
      ),
    },
    {
      id: "vip", title: "Gói VIP và thanh toán",
      body: (
        <Bullets items={[
          <>Giá hiện tại: <B>{vnd(f.amount)} / {f.days} ngày</B>, thanh toán một lần bằng chuyển khoản VietQR. <B>Không tự động gia hạn</B>, không lưu thông tin thẻ.</>,
          "Admin đối soát giao dịch và duyệt thủ công qua Telegram, thường trong vài giờ (tối đa 24 giờ). VIP được tính từ lúc duyệt; gia hạn khi đang còn VIP sẽ cộng dồn số ngày.",
          "Chuyển đúng số tiền và đúng nội dung chuyển khoản hiển thị trên màn hình thanh toán để được duyệt nhanh. Sai nội dung hoặc thiếu tiền có thể bị chậm hoặc từ chối – khi đó hãy liên hệ hỗ trợ kèm biên lai.",
          "Giá có thể thay đổi trong tương lai nhưng không ảnh hưởng tới số ngày VIP bạn đã mua.",
        ]} />
      ),
    },
    {
      id: "hoan-tien", title: "Hoàn tiền",
      body: (
        <Bullets items={[
          <>Đã chuyển khoản nhưng <B>không được duyệt</B> (do lỗi phía chúng tôi hoặc bị từ chối): <B>hoàn 100%</B> trong vòng 7 ngày làm việc sau khi bạn gửi yêu cầu kèm biên lai.</>,
          <>Cloud Phone <B>không dùng được trong 24 giờ đầu</B> sau khi kích hoạt VIP vì lỗi hệ thống: hoàn 100% nếu bạn yêu cầu trong 3 ngày đầu.</>,
          <>Dịch vụ ngừng hoạt động hẳn: hoàn tiền tương ứng với số ngày VIP còn lại.</>,
          <>Không hoàn tiền khi bạn đổi ý sau khi đã dùng, hoặc khi tài khoản bị khoá do vi phạm điều khoản.</>,
        ]} />
      ),
    },
    {
      id: "cloud-phone", title: "Quy định dùng Cloud Phone",
      body: (
        <>
          <Bullets items={[
            <>Hạn mức VIP: tối đa <B>{f.daily} phiên / ngày</B> (đặt lại lúc 07:00 giờ Việt Nam), mỗi phiên tối đa <B>{f.minutes} phút</B>, giữ tối đa {f.parallel} máy cùng lúc.</>,
            <>Mỗi phiên là một máy mới. Khi hết giờ, bấm tắt hoặc đóng tab quá lâu, máy và <B>toàn bộ dữ liệu bên trong bị xoá</B>, không khôi phục được. Hãy tự lưu những gì cần giữ.</>,
            "Số máy có hạn và dùng chung. Vào giờ cao điểm có thể phải chờ máy trống; việc này không được tính là lỗi dịch vụ.",
            <><B>Không</B> đăng nhập ngân hàng, ví điện tử, tài khoản quan trọng hay nhập mật khẩu chính trên Cloud Phone.</>,
          ]} />
          <p><B>Nghiêm cấm</B> dùng Cloud Phone để:</p>
          <Bullets items={[
            "Lừa đảo, giả mạo, phát tán mã độc, tấn công hoặc dò quét hệ thống khác.",
            "Tạo / nuôi tài khoản hàng loạt, spam, click ảo, cày view, gian lận khuyến mãi hay gian lận trò chơi.",
            "Đào tiền ảo, chạy proxy / VPN cho người khác hoặc bất kỳ việc gì làm quá tải hạ tầng.",
            "Truy cập, lưu trữ hay phát tán nội dung vi phạm pháp luật Việt Nam, nội dung xâm hại trẻ em, nội dung vi phạm bản quyền.",
            "Vượt qua hạn mức, chia sẻ phiên cho người khác hoặc can thiệp vào hệ thống quản lý máy.",
          ]} />
          <p>Vi phạm sẽ bị tắt máy ngay, khoá tài khoản không hoàn tiền và có thể bị cung cấp thông tin cho cơ quan chức năng theo yêu cầu hợp lệ.</p>
        </>
      ),
    },
    {
      id: "noi-dung", title: "Nội dung video và bản quyền",
      body: (
        <Bullets items={[
          "Website của Trọng Đại không lưu trữ hay phát tán phim. Thông tin phim lấy từ nguồn công khai; video chỉ được phát từ đường link do người dùng tự dán hoặc từ nguồn công khai.",
          "Bạn chịu trách nhiệm về đường link mình phát và phải có quyền xem nội dung đó.",
          <>Nếu bạn là chủ sở hữu bản quyền và thấy nội dung vi phạm trong thư viện, <ContactLine contact={contact} />. Chúng tôi gỡ nội dung trong vòng 72 giờ sau khi xác minh.</>,
        ]} />
      ),
    },
    {
      id: "tiep-thi", title: "Liên kết tiếp thị",
      body: <p>Góc Deal chứa liên kết tiếp thị liên kết (Shopee Affiliate). Khi bạn mua qua các liên kết này, Website của Trọng Đại có thể nhận hoa hồng nhỏ từ Shopee; <B>giá bạn trả không thay đổi</B>. Giao dịch mua bán diễn ra trên Shopee và theo điều khoản của Shopee.</p>,
    },
    {
      id: "trach-nhiem", title: "Giới hạn trách nhiệm",
      body: (
        <Bullets items={[
          "Dịch vụ được cung cấp theo hiện trạng. Chúng tôi cố gắng duy trì hoạt động ổn định nhưng không cam kết không gián đoạn – nhà cung cấp hạ tầng có thể bảo trì hoặc gặp sự cố.",
          "Chúng tôi không chịu trách nhiệm cho dữ liệu mất trên máy Cloud Phone sau khi phiên kết thúc, hay thiệt hại từ việc bạn đăng nhập tài khoản cá nhân trên Cloud Phone.",
          "Trong mọi trường hợp, trách nhiệm bồi thường tối đa bằng số tiền bạn đã trả cho gói VIP đang dùng.",
        ]} />
      ),
    },
    {
      id: "cham-dut", title: "Tạm ngưng và chấm dứt",
      body: <p>Chúng tôi có thể tạm ngưng hoặc khoá tài khoản vi phạm các điều khoản này. Bạn có thể ngừng sử dụng bất cứ lúc nào và yêu cầu xoá tài khoản theo Chính sách bảo mật.</p>,
    },
    {
      id: "luat", title: "Luật áp dụng và liên hệ",
      body: (
        <>
          <p>Điều khoản được điều chỉnh bởi pháp luật Việt Nam. Tranh chấp được ưu tiên giải quyết bằng thương lượng; nếu không thành sẽ đưa ra cơ quan có thẩm quyền tại Việt Nam.</p>
          <p>Hỗ trợ, khiếu nại hoặc yêu cầu hoàn tiền: <ContactLine contact={contact} />.</p>
          <p>Điều khoản có thể được cập nhật; ngày “Cập nhật lần cuối” ở đầu trang sẽ thay đổi. Tiếp tục sử dụng sau khi cập nhật nghĩa là bạn đồng ý với nội dung mới.</p>
        </>
      ),
    },
  ];
  return (
    <LegalDoc
      kicker="Website của Trọng Đại · Pháp lý"
      title="Điều khoản sử dụng"
      updated={LEGAL_UPDATED}
      intro={<p>Tóm tắt: dùng miễn phí phần lớn tính năng; VIP {vnd(f.amount)} / {f.days} ngày, trả một lần, không tự gia hạn. Cloud Phone là máy dùng xong xoá – không dùng cho tài khoản quan trọng và không dùng vào việc phạm pháp hay spam.</p>}
      sections={sections}
      related={{ href: "/chinh-sach-bao-mat", label: "Chính sách bảo mật" }}
    />
  );
}
