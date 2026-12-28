// /ai-viet - trang huong dan AI Viet (caption / tom tat / dich / viet lai). So luot va gioi han ky tu lay tu cau hinh
// that (lib/tarot-quota, giong ung dung) -> van ban trang khong lech voi han muc dang chay.
import { PenLine } from "lucide-react";
import GuidePage, { H2 } from "../_components/guide/GuidePage";
import { pageMeta } from "@/lib/seo";
import { PAGE_SEO } from "@/lib/page-seo";
import { guideByPath } from "@/lib/guides";
import { kindLimit } from "@/lib/tarot-quota";

const GUIDE = guideByPath("/ai-viet");
const DESCRIPTION = "AI Viết miễn phí bằng tiếng Việt: viết caption Facebook, TikTok, Instagram, Threads, Shopee; tóm tắt văn bản dài; dịch 11 ngôn ngữ; viết lại cho gọn, chuyên nghiệp hoặc sửa chính tả.";

export const metadata = pageMeta({ ...PAGE_SEO[GUIDE.path], path: GUIDE.path });
export const dynamic = "force-dynamic";

const MODES = [
  { name: "Caption", limit: 1500, text: "Mô tả sản phẩm hoặc khoảnh khắc, chọn nền tảng (Facebook, TikTok, Instagram, Threads, Shopee) và giọng (vui vẻ, Gen Z, sang chảnh, chuyên nghiệp, cảm xúc, bán hàng). AI trả về 3 phương án, có thể bật / tắt emoji và hashtag." },
  { name: "Tóm tắt", limit: 8000, text: "Dán bài báo, biên bản họp hay tài liệu dài; chọn độ dài rất ngắn, vừa hoặc chi tiết để lấy ý chính." },
  { name: "Dịch", limit: 4000, text: "Dịch qua lại giữa tiếng Việt, Anh, Trung, Hàn, Nhật, Thái, Pháp, Đức, Tây Ban Nha, Nga, Indonesia, giữ giọng văn tự nhiên." },
  { name: "Viết lại", limit: 4000, text: "Làm câu chữ hay hơn, gọn hơn, chuyên nghiệp hơn, thân thiện hơn, hoặc chỉ sửa lỗi chính tả – ngữ pháp." },
];

const USES = [
  { title: "Bán hàng online", text: "Viết nhanh caption có lời kêu gọi mua hàng cho Shopee, Facebook, TikTok mà không phải nghĩ từ đầu." },
  { title: "Học tập và công việc", text: "Tóm tắt tài liệu dài thành vài ý chính, viết lại email cho lịch sự và rõ ràng hơn." },
  { title: "Đọc tài liệu nước ngoài", text: "Dịch đoạn văn bản sang tiếng Việt (hoặc ngược lại) để đọc hiểu nhanh." },
  { title: "Kiểm tra chính tả", text: "Sửa lỗi gõ, dấu câu và ngữ pháp trước khi đăng bài hay gửi văn bản." },
];

const STEPS = [
  "Bấm “Mở tiện ích” để mở cửa sổ AI Viết trên Sảnh.",
  "Chọn chế độ: Caption, Tóm tắt, Dịch hoặc Viết lại; chỉnh các tùy chọn (nền tảng, giọng, ngôn ngữ, độ dài).",
  "Dán hoặc gõ nội dung rồi bấm tạo. Kết quả có nút sao chép và nút đưa sang Ghi chú.",
  "20 kết quả gần nhất được lưu trên máy bạn để xem lại.",
];

export default function AiVietPage() {
  const free = kindLimit("write");
  const notes = [
    `Khách dùng miễn phí ${free} lượt mỗi ngày (đặt lại lúc 0:00 giờ Việt Nam); thành viên đã được duyệt dùng không giới hạn. Lượt chỉ bị trừ khi AI trả kết quả thành công.`,
    "Nội dung bạn gửi chỉ dùng để tạo kết quả, không lưu trên máy chủ. Đừng dán mật khẩu, số tài khoản hay thông tin nhạy cảm.",
    "AI có thể viết sai sự thật hoặc dịch chưa chuẩn; hãy đọc lại trước khi dùng, nhất là với nội dung quan trọng.",
  ];
  const faq = [
    { q: "AI Viết có mất phí không?", a: `Không. Khách có ${free} lượt mỗi ngày, thành viên đã được duyệt không giới hạn. Website không bán gói trả phí.` },
    { q: "Có cần tài khoản không?", a: "Không bắt buộc. Đăng ký tài khoản bằng Telegram và được admin duyệt thì dùng không giới hạn lượt." },
    { q: "Văn bản dài tối đa bao nhiêu?", a: `Caption ${MODES[0].limit.toLocaleString("vi-VN")} ký tự, tóm tắt ${MODES[1].limit.toLocaleString("vi-VN")} ký tự, dịch và viết lại ${MODES[2].limit.toLocaleString("vi-VN")} ký tự mỗi lần.` },
  ];
  return (
    <GuidePage
      guide={GUIDE}
      description={DESCRIPTION}
      intro="AI Viết là trợ lý viết tiếng Việt ngay trên trình duyệt: tạo caption cho mạng xã hội, tóm tắt văn bản dài, dịch 11 ngôn ngữ và viết lại câu chữ cho gọn, rõ, đúng chính tả."
      icon={PenLine}
      uses={USES}
      steps={STEPS}
      notes={notes}
      faq={faq}
      related={["/ghi-chu", "/que-sang", "/ngay-tot", "/gia-vang"]}
      features={MODES.map((m) => m.name)}
      disclaimer="Nội dung do AI tạo chỉ mang tính tham khảo; bạn chịu trách nhiệm kiểm tra trước khi sử dụng hoặc đăng tải."
    >
      <section className="mt-10" aria-labelledby="chedo-h" data-testid="aiviet-modes">
        <h2 id="chedo-h" className={H2}>4 chế độ viết</h2>
        <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {MODES.map((m) => (
            <div key={m.name} className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
              <dt className="flex items-baseline justify-between gap-3">
                <span className="font-medium text-stone-100">{m.name}</span>
                <span className="font-mono text-xs text-stone-500">tối đa {m.limit.toLocaleString("vi-VN")} ký tự</span>
              </dt>
              <dd className="mt-1 text-sm leading-relaxed text-stone-300">{m.text}</dd>
            </div>
          ))}
        </dl>
      </section>
    </GuidePage>
  );
}
