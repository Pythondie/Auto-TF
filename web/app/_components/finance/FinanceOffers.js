// Khoi "Ưu đãi tài chính" tren trang giá vàng / tỷ giá / lãi suất (server component - co noi dung ca khi chua chay JS).
//  - Du lieu: deal danh muc "tai-chinh" admin dan trong Quản lý Affiliate (Turso). Chua co uu dai -> KHONG hien gi
//    (khong bao gio bia uu dai / so lieu / danh gia).
//  - Minh bach: tieu de ghi ro "Liên kết tiếp thị" + dong giai thich; link rel="sponsored nofollow noopener noreferrer".
//  - Ban cua hang (app Microsoft Store / Google Play): an (data-store-hide) - chinh sach dich vu tai chinh cua cua hang.
//  - Toc do: peekFinanceOffers tra ngay tu ghi nho (stale-while-revalidate), chua co ghi nho -> cho toi da 150 ms.
import { BadgePercent, ExternalLink } from "lucide-react";
import { GlassPanel } from "../glass";
import { safeHref } from "@/lib/affiliate-rules";
import { peekFinanceOffers } from "@/lib/affiliate";

export default async function FinanceOffers({ className = "mt-8" }) {
  const offers = (await peekFinanceOffers()).map((o) => ({ ...o, href: safeHref(o.affiliate_url) })).filter((o) => o.href);
  if (!offers.length) return null;
  return (
    <GlassPanel aria-labelledby="uu-dai-h" className={`${className} p-4 sm:p-6`} data-testid="finance-offers" data-store-hide="">
      <div className="relative z-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="uu-dai-h" className="text-base font-medium text-stone-100">Ưu đãi tài chính</h2>
          <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.14em] text-stone-300">
            <BadgePercent className="size-3" aria-hidden="true" />
            Liên kết tiếp thị
          </span>
        </div>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {offers.map((o) => (
            <li key={o.id} className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5" data-testid="finance-offer">
              <h3 className="font-display text-[17px] leading-snug text-stone-100">{o.title}</h3>
              {o.price_label && <p className="text-gold text-sm font-semibold">{o.price_label}</p>}
              {o.description && <p className="text-xs leading-relaxed text-stone-400">{o.description}</p>}
              <a href={o.href} target="_blank" rel="sponsored nofollow noopener noreferrer"
                className="mt-auto inline-flex min-h-11 items-center justify-center gap-1.5 self-start rounded-control border border-accent-300/40 bg-accent-400/90 px-4 text-sm font-semibold text-black shadow-soft outline-offset-2 transition-colors hover:bg-accent-300">
                Xem ưu đãi <ExternalLink className="size-3.5" aria-hidden="true" />
                <span className="sr-only"> {o.title} (mở tab mới, liên kết tiếp thị)</span>
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs leading-relaxed text-stone-500">
          Đây là liên kết tiếp thị: nếu bạn đăng ký qua link, website có thể nhận hoa hồng từ đối tác, điều kiện bạn nhận không đổi.
          Hãy đọc kỹ biểu phí, lãi suất và điều khoản trên trang chính thức của đơn vị trước khi đăng ký. Không phải lời khuyên đầu tư.
        </p>
      </div>
    </GlassPanel>
  );
}
