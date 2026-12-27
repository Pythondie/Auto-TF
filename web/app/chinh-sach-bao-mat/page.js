// Chinh sach bao mat (server component tinh). Viet ngan, khong neu chi tiet ky thuat / ten nha cung cap / ten cookie.
// Sua cach thu thap du lieu thi kiem tra lai trang nay cho dung su that.
import { LEGAL_UPDATED, legalContact } from "@/lib/legal";
import { adsEnabled } from "@/lib/ads";
import { pageMeta } from "@/lib/seo";
import { B, Bullets, ContactLine, LegalDoc } from "../_components/LegalDoc";

export const metadata = pageMeta({
  title: "Chính sách quyền riêng tư",
  description: "Cách Website của Trọng Đại bảo vệ dữ liệu của bạn và quyền của bạn với dữ liệu cá nhân.",
  path: "/chinh-sach-bao-mat",
});

export default function PrivacyPage() {
  const contact = legalContact();
  // Noi dung phai dung su that: chi noi ve quang cao Google khi AdSense dang bat (ADSENSE_CLIENT)
  const ads = adsEnabled();
  const sections = [
    {
      id: "pham-vi", title: "Phạm vi",
      body: <p>Chính sách này áp dụng cho Website của Trọng Đại, mọi tiện ích trên sảnh và bot Telegram đi kèm. Dữ liệu cá nhân được xử lý theo pháp luật Việt Nam, bao gồm Nghị định 13/2023/NĐ-CP.</p>,
    },
    {
      id: "thu-thap", title: "Dữ liệu chúng tôi có thể nhận",
      body: (
        <Bullets items={[
          <>Phần lớn những gì bạn tạo ra – ghi chú, việc cần làm, nhật ký, lịch sử xem, ngày sinh bạn nhập – <B>nằm trên thiết bị của bạn</B>, không gửi lên máy chủ.</>,
          "Khi bạn nhờ AI trả lời, nội dung bạn gửi chỉ được dùng để tạo câu trả lời, không gắn với danh tính và không được lưu lại.",
          "Khi đăng ký tài khoản: định danh Telegram công khai và trạng thái duyệt tài khoản. Không có mật khẩu, số điện thoại hay danh bạ.",
          "Khi quyên góp: giao dịch diễn ra giữa bạn và ngân hàng – website không nhận số thẻ hay mã OTP ngân hàng.",
          "Khi dùng Cảnh báo giá qua Telegram: định danh Telegram, các mức giá bạn đặt và đơn gói Pro (mã đơn, số tiền, thời hạn). Thanh toán là chuyển khoản ngân hàng – website không nhận số thẻ hay OTP.",
          "Khi đăng ký danh sách chờ (AI Viết Premium, báo cáo chuyên sâu, cảnh báo giá vàng): chỉ email và gói bạn chọn, dùng để báo 1 lần khi ra mắt. Gỡ bất cứ lúc nào bằng nút “Gỡ email” trong form.",
          "Thống kê lượt dùng ẩn danh: chỉ là bộ đếm gộp theo ngày (ví dụ “Giá vàng được mở 42 lần”, nguồn truy cập theo tên miền giới thiệu). Không dùng cookie theo dõi, không lưu IP hay mã định danh. Trình duyệt bật Do Not Track / Global Privacy Control sẽ không được đếm.",
          "Một số thông tin kỹ thuật tối thiểu để giữ an toàn cho hệ thống.",
        ]} />
      ),
    },
    {
      id: "ung-dung", title: "Ứng dụng Diejj134 và Tarot Ơi",
      body: (
        <Bullets items={[
          "Ứng dụng Diejj134 (Google Play, Microsoft Store) mở chính website này trong trình duyệt của máy, chỉ gồm các tiện ích hằng ngày, và tuân theo toàn bộ chính sách này.",
          <>Ứng dụng <B>không xin quyền</B> truy cập danh bạ, vị trí, ảnh, micro hay camera; không có tài khoản và không có quảng cáo theo dõi. Bản Diejj134 không có tính năng AI.</>,
          "Ghi chú, việc cần làm, nhật ký nằm trên thiết bị của bạn; gỡ ứng dụng hoặc xoá dữ liệu trình duyệt là xoá hết.",
          <>Ứng dụng <B>Tarot Ơi</B> (cùng nhà phát triển) chỉ gồm trang Tarot. Lá bài được rút ngay trên máy; lịch sử rút bài và “Lá bài hôm nay” lưu trên thiết bị. Chỉ khi bạn bấm “Luận giải bằng AI”, câu hỏi và tên các lá mới được gửi tới nhà cung cấp AI để tạo lời luận giải – không kèm ngày sinh hay danh tính, không lưu lại.</>,
          <>Nội dung do AI tạo có nút <B>Báo cáo nội dung</B>: báo cáo gồm lý do, ghi chú (nếu có) và đoạn nội dung bị báo cáo, được gửi cho quản trị viên để xem xét – không kèm địa chỉ IP hay thông tin nhận dạng.</>,
        ]} />
      ),
    },
    {
      id: "muc-dich", title: "Mục đích",
      body: (
        <Bullets items={[
          "Vận hành các tiện ích, đăng nhập và lưu dữ liệu cho tài khoản đã duyệt.",
          "Bảo vệ hệ thống và người dùng khỏi lạm dụng.",
          "Hỗ trợ khi bạn liên hệ.",
          ads
            ? <>Chúng tôi <B>không</B> bán dữ liệu. Một số trang trên website hiển thị quảng cáo do Google cung cấp (xem mục Cookie).</>
            : <>Chúng tôi <B>không</B> bán dữ liệu, <B>không</B> quảng cáo theo dõi.</>,
        ]} />
      ),
    },
    {
      id: "cookie", title: "Cookie",
      body: ads ? (
        <>
          <p>Website dùng cookie cần thiết để hoạt động và ghi nhớ lựa chọn của bạn.</p>
          <p className="mt-3">Một số trang (giá vàng, tỷ giá, lãi suất, công cụ) hiển thị quảng cáo của <B>Google AdSense</B>. Google và đối tác có thể dùng cookie để hiển thị quảng cáo dựa trên các lần bạn truy cập website này và website khác. Bạn có thể tắt quảng cáo cá nhân hoá tại <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">adssettings.google.com</a>; xem cách Google dùng dữ liệu tại <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">policies.google.com</a>. Ứng dụng trên Google Play / Microsoft Store không hiển thị quảng cáo.</p>
        </>
      ) : <p>Chỉ dùng cookie cần thiết để website hoạt động và ghi nhớ lựa chọn của bạn. Không có cookie quảng cáo.</p>,
    },
    {
      id: "chia-se", title: "Chia sẻ dữ liệu",
      body: <p>Dữ liệu chỉ đi qua các đối tác hạ tầng cần thiết để dịch vụ chạy được, có thể đặt ngoài Việt Nam, và chỉ trong phạm vi tối thiểu. Chúng tôi chỉ cung cấp dữ liệu cho cơ quan nhà nước khi có yêu cầu hợp lệ theo pháp luật.</p>,
    },
    {
      id: "luu-tru", title: "Lưu trữ",
      body: <p>Dữ liệu trên thiết bị do bạn toàn quyền kiểm soát và có thể xoá bất cứ lúc nào trong cài đặt trình duyệt. Dữ liệu tài khoản được giữ khi tài khoản còn hoạt động và được xoá khi bạn yêu cầu, trừ phần pháp luật buộc phải giữ.</p>,
    },
    {
      id: "bao-mat", title: "Bảo mật",
      body: <p>Kết nối luôn được mã hoá và hệ thống được bảo vệ nhiều lớp. Dù vậy, không hệ thống nào an toàn tuyệt đối – <B>đừng nhập thông tin ngân hàng hay tài khoản quan trọng</B> vào bất kỳ tiện ích nào.</p>,
    },
    {
      id: "quyen", title: "Quyền của bạn",
      body: <p>Bạn có quyền được biết, xem, sửa, yêu cầu xoá dữ liệu và rút lại sự đồng ý. Để thực hiện, <ContactLine contact={contact} />. Chúng tôi phản hồi trong vòng 72 giờ.</p>,
    },
    {
      id: "tre-em", title: "Trẻ em",
      body: <p>Dịch vụ không dành cho người dưới 16 tuổi nếu chưa có sự đồng ý của cha mẹ hoặc người giám hộ.</p>,
    },
    {
      id: "thay-doi", title: "Thay đổi",
      body: <p>Khi chính sách thay đổi, ngày cập nhật ở đầu trang sẽ được đổi. Thay đổi quan trọng sẽ được thông báo trước.</p>,
    },
  ];
  return (
    <LegalDoc
      kicker="Website của Trọng Đại · Pháp lý"
      title="Chính sách quyền riêng tư"
      updated={LEGAL_UPDATED}
      intro={<p>Dữ liệu của bạn phần lớn ở lại trên thiết bị của bạn. Chúng tôi giữ ít nhất có thể, không bán và không theo dõi.</p>}
      sections={sections}
      related={{ href: "/dieu-khoan", label: "Điều khoản sử dụng" }}
    />
  );
}
