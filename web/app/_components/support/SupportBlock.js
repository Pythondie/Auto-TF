// Khoi "Cần hỗ trợ thanh toán hoặc tài khoản?" (server component): bot Telegram + email / trang ho tro tu ENV.
// Dung o /ho-tro, /quyen-gop, /tai-khoan. Khong co kenh nao cau hinh -> van huong dan qua bot dang nhap.
import { LifeBuoy, Mail, MessageCircle, ExternalLink } from "lucide-react";
import { supportInfo } from "@/lib/support";

const LINK = "inline-flex min-h-11 items-center gap-2 rounded-control border border-white/10 bg-white/[0.04] px-3 text-sm text-stone-100 transition hover:border-white/25 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]";

export default function SupportBlock({ className = "", headingLevel = 2 }) {
  const { telegram, email, url } = supportInfo();
  const H = headingLevel === 3 ? "h3" : "h2";
  return (
    <section aria-labelledby="hotro-h" data-testid="support-block" className={`rounded-[var(--glass-radius)] border border-white/10 bg-white/[0.03] p-4 ${className}`}>
      <H id="hotro-h" className="flex items-center gap-2 text-base font-medium text-stone-100">
        <LifeBuoy className="size-4 text-accent-300" aria-hidden="true" /> Cần hỗ trợ thanh toán hoặc tài khoản?
      </H>
      <p className="mt-2 text-sm leading-relaxed text-stone-300">
        {telegram
          ? <>Nhắn cho bot Telegram <span className="text-stone-100">@{telegram.telegram}</span> rồi gõ <code className="font-mono text-stone-100">/hotro</code> kèm nội dung (mã giao dịch nếu có); yêu cầu sẽ được chuyển tới admin.</>
          : <>Nhắn cho bot Telegram của website (bot bạn dùng để đăng nhập) rồi gõ <code className="font-mono text-stone-100">/hotro</code> kèm nội dung (mã giao dịch nếu có).</>}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {telegram && (
          <a href={telegram.url} target="_blank" rel="noopener noreferrer" className={LINK} data-testid="support-telegram">
            <MessageCircle className="size-4" aria-hidden="true" /> Mở bot Telegram
          </a>
        )}
        {email && (
          <a href={`mailto:${email}`} className={LINK} data-testid="support-email">
            <Mail className="size-4" aria-hidden="true" /> {email}
          </a>
        )}
        {url && (
          <a href={url} target="_blank" rel="noopener noreferrer" className={LINK} data-testid="support-url">
            <ExternalLink className="size-4" aria-hidden="true" /> Trang hỗ trợ
          </a>
        )}
      </div>
      <p className="mt-3 text-xs text-stone-500">Đừng gửi mật khẩu, mã OTP hay số thẻ qua bất kỳ kênh nào – admin không bao giờ hỏi những thông tin này.</p>
    </section>
  );
}
