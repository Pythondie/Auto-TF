// /ghi-chu - trang huong dan Ghi chu & Viec can lam. Vi du "tach viec tu ghi chu" chay that bang ham linesToTasks
// (cung ham ung dung dung) ngay tren may chu -> noi dung trang dung voi hanh vi thuc te.
import { NotebookPen } from "lucide-react";
import GuidePage, { H2 } from "../_components/guide/GuidePage";
import { pageMeta } from "@/lib/seo";
import { PAGE_SEO } from "@/lib/page-seo";
import { guideByPath } from "@/lib/guides";
import { linesToTasks } from "@/lib/todo-text";

const GUIDE = guideByPath("/ghi-chu");
const DESCRIPTION = "Ghi chú và danh sách việc cần làm online miễn phí: đặt hạn, mức ưu tiên, ghim ghi chú, tìm kiếm, tách gạch đầu dòng thành việc, nối với Pomodoro để tập trung. Không cần tài khoản.";

export const metadata = pageMeta({ ...PAGE_SEO[GUIDE.path], path: GUIDE.path });
export const dynamic = "force-dynamic";

const SAMPLE = "Chuẩn bị đi Đà Lạt cuối tuần\n- Đặt phòng homestay\n- Mua vé xe giường nằm\n* Sạc pin dự phòng\n1. Gọi mẹ báo lịch\nNhớ mang áo khoác";

const USES = [
  { title: "Danh sách việc trong ngày", text: "Thêm việc, đặt hạn (hôm nay, quá hạn được tô màu) và mức ưu tiên Thường / Quan trọng / Gấp." },
  { title: "Ghi chú nhanh", text: "Ghi ý tưởng, danh sách mua sắm, số liệu cần nhớ; ghim ghi chú quan trọng lên đầu và tìm kiếm theo từ khóa." },
  { title: "Từ ghi chú thành việc", text: "Các dòng bắt đầu bằng “-”, “*”, “•”, “[ ]” hoặc “1.” trong ghi chú được tách thành việc cần làm chỉ với một lần bấm." },
  { title: "Tập trung với Pomodoro", text: "Danh sách việc dùng chung với Pomodoro: bấm biểu tượng đồng hồ “Tập trung với Pomodoro” ở một việc để bắt đầu phiên đếm giờ cho việc đó." },
];

const STEPS = [
  "Bấm “Mở tiện ích” để mở cửa sổ Ghi chú & Việc cần làm trên Sảnh.",
  "Mục Việc cần làm: gõ việc, chọn hạn và mức ưu tiên rồi thêm; đánh dấu xong khi hoàn thành.",
  "Mục Ghi chú: viết ghi chú, ghim hoặc tìm kiếm; bấm “Tạo việc từ - …” để biến các gạch đầu dòng thành việc cần làm.",
  "Cần câu chữ gọn hơn? Dùng nút AI tóm tắt / sửa chính tả ngay trong ghi chú (tính vào lượt AI Viết).",
];

const NOTES = [
  "Ghi chú và việc cần làm lưu trong trình duyệt trên máy bạn, không gửi lên máy chủ. Xóa dữ liệu trình duyệt hoặc dùng tab ẩn danh sẽ mất dữ liệu.",
  "Dữ liệu không tự đồng bộ giữa các thiết bị; hãy sao chép những ghi chú quan trọng ra nơi khác.",
  "Chỉ khi bấm nút AI, nội dung ghi chú đó mới được gửi đi để xử lý (không lưu lại).",
];

const FAQ = [
  { q: "Có cần đăng ký tài khoản không?", a: "Không. Mở trang là dùng được ngay; dữ liệu nằm trên trình duyệt của bạn." },
  { q: "Đổi điện thoại thì ghi chú có còn không?", a: "Không tự chuyển sang. Ghi chú lưu riêng trên từng trình duyệt, nên hãy sao chép nội dung quan trọng trước khi đổi máy hoặc xóa dữ liệu." },
  { q: "Một ghi chú tách được bao nhiêu việc?", a: "Tối đa 30 việc mỗi lần, mỗi việc dài tối đa 120 ký tự." },
];

export default function GhiChuPage() {
  const tasks = linesToTasks(SAMPLE);
  return (
    <GuidePage
      guide={GUIDE}
      description={DESCRIPTION}
      intro="Ghi chú & Việc cần làm gom ghi chú nhanh và danh sách việc vào một chỗ: đặt hạn, ưu tiên, ghim, tìm kiếm và tách gạch đầu dòng thành việc – dùng ngay, không cần tài khoản."
      icon={NotebookPen}
      uses={USES}
      steps={STEPS}
      notes={NOTES}
      faq={FAQ}
      related={["/ai-viet", "/ngay-tot", "/que-sang", "/nhan-tin"]}
      features={["Việc cần làm có hạn và ưu tiên", "Ghi chú ghim, tìm kiếm", "Tách việc từ ghi chú", "Nối với Pomodoro"]}
      disclaimer="Dữ liệu ghi chú do bạn tự quản lý trên thiết bị của mình; website không thể khôi phục khi dữ liệu trình duyệt bị xóa."
    >
      <section className="mt-10" aria-labelledby="vidu-h" data-testid="ghichu-example">
        <h2 id="vidu-h" className={H2}>Ví dụ: tách việc từ ghi chú</h2>
        <div className="mt-4 grid max-w-4xl grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <h3 className="text-sm text-stone-400">Ghi chú bạn viết</h3>
            <pre className="mt-2 whitespace-pre-wrap font-mono text-sm leading-relaxed text-stone-200">{SAMPLE}</pre>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <h3 className="text-sm text-stone-400">Việc cần làm được tạo ({tasks.length})</h3>
            <ul className="mt-2 space-y-1.5 text-sm text-stone-200">
              {tasks.map((t) => (
                <li key={t} className="flex gap-2"><span aria-hidden="true" className="mt-1 size-3.5 shrink-0 rounded border border-white/30" />{t}</li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-stone-500">Dòng tiêu đề và dòng không có gạch đầu dòng được giữ lại trong ghi chú.</p>
          </div>
        </div>
      </section>
    </GuidePage>
  );
}
