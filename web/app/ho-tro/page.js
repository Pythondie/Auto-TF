// /ho-tro - kenh ho tro tai khoan / quyen gop. Trang tien ich (khong index, khong vao sitemap): noi dung ngan, chi
// dan kenh lien he (bot Telegram + SUPPORT_EMAIL / SUPPORT_URL tu ENV).
import Link from "next/link";
import { CinemaShell } from "../cinema/_ui/ui";
import SupportBlock from "../_components/support/SupportBlock";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Hỗ trợ",
  description: "Liên hệ hỗ trợ Website của Trọng Đại: tài khoản Telegram, quyên góp, quyền dữ liệu cá nhân.",
  path: "/ho-tro",
  index: false,
});
export const dynamic = "force-dynamic"; // kenh lien he doc tu bien moi truong luc chay

const TOPICS = [
  { q: "Đăng nhập, duyệt tài khoản", a: "Tài khoản đăng nhập bằng Telegram; tài khoản mới cần admin duyệt mới lưu được dữ liệu lên Cloud." },
  { q: "Quyên góp đã chuyển nhưng chưa thấy xác nhận", a: "Quyên góp là tự nguyện và không mở khóa tính năng nào; website không tự xác nhận giao dịch. Nếu cần kiểm tra, gửi mã giao dịch qua bot." },
  { q: "Xem, sửa hoặc xóa dữ liệu cá nhân", a: "Gõ /hotro trong bot kèm yêu cầu; chi tiết quyền của bạn có trong Chính sách quyền riêng tư." },
];

export default function SupportPage() {
  return (
    <CinemaShell kicker="Website của Trọng Đại" title="Hỗ trợ">
      <div className="max-w-3xl">
        <p className="text-base leading-relaxed text-stone-300">Mọi tiện ích trên website đều miễn phí. Nếu gặp vấn đề với tài khoản, quyên góp hoặc dữ liệu cá nhân, hãy liên hệ qua các kênh dưới đây.</p>
        <SupportBlock className="mt-6" />
        <h2 className="mt-10 font-heading text-3xl font-semibold text-stone-100">Thường gặp</h2>
        <dl className="mt-4 space-y-3">
          {TOPICS.map((t) => (
            <div key={t.q} className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
              <dt className="font-medium text-stone-100">{t.q}</dt>
              <dd className="mt-1 text-sm leading-relaxed text-stone-300">{t.a}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 text-sm text-stone-400">
          Xem thêm <Link href="/dieu-khoan" prefetch={false} className="text-accent-200 underline underline-offset-4 hover:text-accent-100">Điều khoản sử dụng</Link> và{" "}
          <Link href="/chinh-sach-bao-mat" prefetch={false} className="text-accent-200 underline underline-offset-4 hover:text-accent-100">Chính sách quyền riêng tư</Link>.
        </p>
      </div>
    </CinemaShell>
  );
}
