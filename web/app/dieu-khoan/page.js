// Dieu khoan su dung (server component tinh). Han muc Cloud Phone doc tu cau hinh dang chay.
import { LEGAL_UPDATED, legalContact, serviceFacts } from "@/lib/legal";
import { pageMeta } from "@/lib/seo";
import { B, Bullets, ContactLine, LegalDoc } from "../_components/LegalDoc";

export const metadata = pageMeta({
  title: "Điều khoản sử dụng",
  description: "Điều khoản dùng Website của Trọng Đại: các tiện ích miễn phí, tài khoản Telegram, quyên góp tự nguyện, Cloud Phone Android, hành vi bị cấm, nội dung video và giới hạn trách nhiệm.",
  path: "/dieu-khoan",
});

export default function TermsPage() {
  const [contact, f] = [legalContact(), serviceFacts()];
  const sections = [
    {
      id: "chap-nhan", title: "Chấp nhận điều khoản",
      body: <p>Khi truy cập hoặc dùng Website của Trọng Đại (website và bot Telegram), bạn đồng ý với các điều khoản này và <a href="/chinh-sach-bao-mat" className="text-accent-200 underline underline-offset-4">Chính sách quyền riêng tư</a>. Nếu không đồng ý, vui lòng ngừng sử dụng.</p>,
    },
    {
      id: "dich-vu", title: "Dịch vụ",
      body: (
        <>
          <p>Website của Trọng Đại là một trang web đa tiện ích chạy trong trình duyệt: Tử vi, Tarot, Kinh Dịch, xem ngày tốt, hợp tuổi, giải mộng, AI viết, ghi chú, Pomodoro, giá vàng, tỷ giá, đổi đơn vị, Rạp phim, Trạm Game, Kho dữ liệu, Góc Deal… và <B>Cloud Phone</B> (máy Android chạy trên đám mây, chỉ mở cho người được cấp quyền).</p>
          <p>Mọi tiện ích đều miễn phí và không cần tài khoản. Lưu dữ liệu lên Cloud cần tài khoản đã được admin duyệt.</p>
          <p>Website đang trong <B>giai đoạn thử nghiệm</B>: tính năng, giao diện và hạn mức có thể thay đổi hoặc tạm gián đoạn mà không báo trước.</p>
        </>
      ),
    },
    {
      id: "tai-khoan", title: "Tài khoản",
      body: (
        <Bullets items={[
          "Đăng nhập bằng tài khoản Telegram của bạn. Bạn chịu trách nhiệm giữ an toàn tài khoản Telegram và thiết bị đã đăng nhập.",
          "Tài khoản mới cần admin duyệt trước khi lưu được dữ liệu lên Cloud. Admin có quyền từ chối hoặc thu hồi việc duyệt bất cứ lúc nào; khi đó dữ liệu vẫn nằm trên trình duyệt của bạn.",
          "Mỗi tài khoản dành cho một người. Không chia sẻ, bán lại hay cho thuê tài khoản.",
          "Nếu nghi ngờ bị lộ phiên đăng nhập, hãy dùng “Đăng xuất mọi thiết bị” trong trang Tài khoản.",
        ]} />
      ),
    },
    {
      id: "quyen-gop", title: "Quyên góp",
      body: (
        <Bullets items={[
          <>Quyên góp là <B>hoàn toàn tự nguyện</B>, số tiền tuỳ tâm, chuyển khoản trực tiếp. Website không lưu thông tin thẻ hay tài khoản ngân hàng của bạn.</>,
          <>Quyên góp <B>không đổi lấy</B> quyền lợi, tính năng hay ưu tiên nào và không được hoàn lại.</>,
          "Gói VIP trả phí đã ngừng. Nếu bạn từng thanh toán VIP và cần hỗ trợ, hãy liên hệ qua kênh hỗ trợ bên dưới.",
        ]} />
      ),
    },
    {
      id: "cloud-phone", title: "Quy định dùng Cloud Phone",
      body: (
        <>
          <Bullets items={[
            <>Cloud Phone chỉ mở cho admin và người được cấp quyền truy cập; quyền có thể bị thu hồi bất cứ lúc nào.</>,
            <>Hạn mức: tối đa <B>{f.daily} phiên / ngày</B> (đặt lại lúc 07:00 giờ Việt Nam), mỗi phiên tối đa <B>{f.minutes} phút</B>, giữ tối đa {f.parallel} máy cùng lúc.</>,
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
          <p>Vi phạm sẽ bị tắt máy ngay, thu hồi quyền truy cập và có thể bị cung cấp thông tin cho cơ quan chức năng theo yêu cầu hợp lệ.</p>
        </>
      ),
    },
    {
      id: "noi-dung-video", title: "Nội dung video và bản quyền",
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
      body: (
        <>
          <p>Góc Deal chứa liên kết tiếp thị liên kết (Shopee Affiliate). Khi bạn mua qua các liên kết này, Website của Trọng Đại có thể nhận hoa hồng nhỏ từ Shopee; <B>giá bạn trả không thay đổi</B>. Giao dịch mua bán diễn ra trên Shopee và theo điều khoản của Shopee.</p>
          <p>Khối &quot;Ưu đãi tài chính&quot; trên các trang giá vàng, tỷ giá, lãi suất cũng là liên kết tiếp thị (qua mạng tiếp thị liên kết như AccessTrade). Nếu bạn đăng ký sản phẩm của ngân hàng / công ty tài chính qua các liên kết này, website có thể nhận hoa hồng từ đối tác; <B>điều kiện bạn nhận không thay đổi</B>. Website không phải đơn vị cung cấp sản phẩm tài chính và không tư vấn đầu tư: hãy đọc kỹ biểu phí, lãi suất và điều khoản trên trang chính thức của đơn vị trước khi đăng ký.</p>
        </>
      ),
    },
    {
      id: "trach-nhiem", title: "Giới hạn trách nhiệm",
      body: (
        <Bullets items={[
          "Dịch vụ được cung cấp theo hiện trạng. Chúng tôi cố gắng duy trì hoạt động ổn định nhưng không cam kết không gián đoạn – nhà cung cấp hạ tầng có thể bảo trì hoặc gặp sự cố.",
          "Chúng tôi không chịu trách nhiệm cho dữ liệu mất trên máy Cloud Phone sau khi phiên kết thúc, hay thiệt hại từ việc bạn đăng nhập tài khoản cá nhân trên Cloud Phone.",
          "Nội dung do AI tạo, tử vi, Tarot, quẻ và ngày tốt chỉ mang tính tham khảo; không phải lời khuyên tài chính, pháp lý, y tế hay tâm lý. Bạn tự cân nhắc trước khi dựa vào đó để quyết định.",
          "Giá vàng, tỷ giá, lãi suất lấy từ nguồn công khai và ghi rõ nguồn, giờ cập nhật; số liệu có thể chậm hoặc khác giá giao dịch thực tế tại cửa hàng, ngân hàng.",
        ]} />
      ),
    },
    {
      id: "cham-dut", title: "Tạm ngưng và chấm dứt",
      body: <p>Chúng tôi có thể tạm ngưng hoặc khoá tài khoản vi phạm các điều khoản này. Bạn có thể ngừng sử dụng bất cứ lúc nào và yêu cầu xoá tài khoản theo Chính sách quyền riêng tư.</p>,
    },
    {
      id: "luat", title: "Luật áp dụng và liên hệ",
      body: (
        <>
          <p>Điều khoản được điều chỉnh bởi pháp luật Việt Nam. Tranh chấp được ưu tiên giải quyết bằng thương lượng; nếu không thành sẽ đưa ra cơ quan có thẩm quyền tại Việt Nam.</p>
          <p>Hỗ trợ hoặc khiếu nại: <ContactLine contact={contact} />.</p>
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
      intro={<p>Tóm tắt: mọi tiện ích miễn phí; lưu dữ liệu lên Cloud cần tài khoản Telegram được admin duyệt; quyên góp là tự nguyện. Cloud Phone là máy dùng xong xoá – không dùng cho tài khoản quan trọng và không dùng vào việc phạm pháp hay spam.</p>}
      sections={sections}
      related={{ href: "/chinh-sach-bao-mat", label: "Chính sách quyền riêng tư" }}
    />
  );
}
