// /mang-xa-hoi - Tien ich TikTok · Instagram: trang huong dan (noi dung that render tu may chu) + tien ich dung ngay tren trang
// (cung component voi ung dung "social" tren Sanh - /?app=social). Du lieu cong khai qua Monid (mien phi, lib/monid/social.ts).
// Chua cau hinh MONID_API_KEY -> 404 (trang an, khong vao sitemap).
import { notFound } from "next/navigation";
import { AtSign } from "lucide-react";
import GuidePage, { H2 } from "../_components/guide/GuidePage";
import { pageMeta } from "@/lib/seo";
import { monidEnabled } from "@/lib/monid/server";
import MangXaHoi from "../_apps/MangXaHoi";

const GUIDE = { path: "/mang-xa-hoi", name: "TikTok · Instagram", app: "social" };
const DESCRIPTION = "Xem hồ sơ, video và Reels của tài khoản TikTok, Instagram công khai; số liệu, bình luận và lời thoại của một bài; tìm video TikTok theo từ khóa – miễn phí, không cần đăng nhập.";

export const metadata = pageMeta({ title: "Tra cứu TikTok, Instagram", description: DESCRIPTION, path: GUIDE.path, dash: true });
// CSP nonce -> render theo request
export const dynamic = "force-dynamic";

const USES = [
  { title: "Xem nhanh một tài khoản", text: "Số người theo dõi, số bài, tổng lượt thích (TikTok) và các video / bài đăng mới nhất kèm lượt xem, tim, bình luận." },
  { title: "Đo độ hot của một bài", text: "Dán link video TikTok để xem lượt xem, tim, bình luận, chia sẻ, tỷ lệ tương tác và hashtag; Instagram xem bình luận nổi bật." },
  { title: "Lấy lời thoại video TikTok", text: "Chép lại lời nói trong video để đọc nhanh, trích dẫn hoặc đưa sang AI Viết tóm tắt / viết caption." },
  { title: "Tìm ý tưởng nội dung", text: "Tìm video TikTok theo từ khóa, sắp xếp theo mức liên quan, nhiều tim nhất hoặc mới nhất." },
];

const STEPS = [
  "Chọn tab: Tài khoản, Link bài hoặc Tìm TikTok.",
  "Tài khoản: chọn TikTok hoặc Instagram, nhập tên (vd. @nasa) hay dán link trang cá nhân rồi bấm Xem. Với Instagram có thêm mục Reels.",
  "Link bài: dán link video TikTok hoặc bài / Reel Instagram rồi bấm Phân tích; với TikTok bấm thêm Lấy lời thoại nếu cần.",
  "Kết quả đầu tiên có thể mất 10–40 giây (nguồn chậm); cùng tài khoản / link trong 6 giờ hiện lại ngay.",
];

const NOTES = [
  "Chỉ đọc dữ liệu công khai: tài khoản riêng tư chỉ xem được hồ sơ; bài đã xóa hoặc bị ẩn sẽ báo không tìm thấy.",
  "Số liệu lấy tại thời điểm tra cứu và lưu tạm 6 giờ – có thể chênh với ứng dụng gốc. Mỗi kết quả ghi rõ giờ lấy.",
  "Mỗi người tra được 15 lần mỗi ngày; toàn website có hạn mức miễn phí chung, hết lượt sẽ báo rõ và mở lại lúc 7:00 sáng hôm sau.",
  "Không cần và không bao giờ hỏi mật khẩu TikTok / Instagram. Website không liên kết với TikTok hay Instagram (Meta).",
];

const FAQ = [
  { q: "Có mất phí không?", a: "Không. Tiện ích dùng nguồn dữ liệu công khai miễn phí, có giới hạn lượt mỗi ngày để giữ miễn phí cho mọi người." },
  { q: "Có xem được tài khoản riêng tư không?", a: "Không. Chỉ xem được thông tin công khai; tài khoản riêng tư chỉ hiện hồ sơ (tên, số người theo dõi)." },
  { q: "Instagram có tìm theo từ khóa không?", a: "Chưa. Hiện chỉ tìm được video TikTok theo từ khóa; Instagram tra theo tên tài khoản hoặc link bài." },
  { q: "Vì sao không có ảnh / video xem trực tiếp?", a: "Ảnh và video của TikTok / Instagram dùng đường dẫn hết hạn sau vài giờ; bấm Mở để xem bài gốc trên ứng dụng." },
];

export default function MangXaHoiPage() {
  if (!monidEnabled()) notFound();
  return (
    <GuidePage
      guide={GUIDE}
      description={DESCRIPTION}
      intro="Tra cứu tài khoản và bài đăng TikTok, Instagram công khai ngay trên trình duyệt: hồ sơ, video, Reels, số liệu, bình luận, lời thoại video TikTok và tìm video theo từ khóa."
      icon={AtSign}
      uses={USES}
      steps={STEPS}
      notes={NOTES}
      faq={FAQ}
      related={["/ai-viet", "/cinema", "/ghi-chu"]}
      features={["Hồ sơ tài khoản", "Video / bài đăng / Reels", "Số liệu và bình luận bài", "Lời thoại video TikTok", "Tìm video TikTok"]}
    >
      <section className="mt-10" aria-labelledby="dung-ngay-h">
        <h2 id="dung-ngay-h" className={H2}>Dùng ngay</h2>
        <div className="mt-4 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]">
          <MangXaHoi />
        </div>
      </section>
    </GuidePage>
  );
}
