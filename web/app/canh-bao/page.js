// /canh-bao - Canh bao gia vang / ngoai te qua Telegram (Task 47): 1 canh bao mien phi, goi Pro tra phi.
// Thanh toan: VietQR vao tai khoan quyen gop BIDV (lib/donation.js), noi dung "ATF <ma don>" - ma don tao trong bot (/pro).
// Gia hien tai lay tu Data Cache (getData) - cung nguon voi /gia-vang, /ty-gia. Render san tu server (khong can JS).
import Link from "next/link";
import { CinemaShell, Glass } from "../cinema/_ui/ui";
import { alertsLink, loadMarket } from "@/lib/alerts/server";
import { currentValue, fmtValue, fmtVnd, FREE_LIMIT, plans, PRO_LIMIT } from "@/lib/alerts/core";
import { donationConfig } from "@/lib/donation";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Cảnh báo giá vàng, tỷ giá qua Telegram",
  description: "Đặt cảnh báo giá vàng SJC, nhẫn 999.9, vàng thế giới và tỷ giá USD, EUR, JPY… – bot Telegram nhắn ngay khi giá chạm mức bạn đặt, kiểm tra mỗi 10 phút. 1 cảnh báo miễn phí.",
  path: "/canh-bao",
});
export const dynamic = "force-dynamic";

const btn = "inline-flex min-h-11 items-center justify-center rounded-full border border-white/15 bg-white/[0.08] px-5 py-2 text-sm font-medium text-stone-100 transition-colors hover:bg-white/[0.14]";
const LIVE = [
  { key: "sjc", label: "Vàng miếng SJC (bán)" },
  { key: "nhan", label: "Nhẫn 999.9 (bán)" },
  { key: "xau", label: "Vàng thế giới" },
  { key: "usd", label: "USD Vietcombank (bán)" },
];

export default async function CanhBaoPage() {
  const [market, link, proLink] = await Promise.all([loadMarket().catch(() => null), alertsLink("canhbao"), alertsLink("pro")]);
  const bank = donationConfig();
  const ps = plans();
  const live = LIVE.map((x) => {
    const v = market ? currentValue(x.key, market.gold, market.fx) : null;
    const unit = x.key === "xau" ? "USD/oz" : x.key === "usd" ? "VND" : "VND/lượng";
    return { ...x, text: v === null ? "–" : fmtValue(unit, v) };
  });

  return (
    <CinemaShell kicker="Website của Trọng Đại" title="Cảnh báo giá">
      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <Glass className="p-6 sm:p-8">
          <div className="relative z-10 space-y-4 text-[15px] leading-relaxed text-stone-300">
            <h2 className="font-display text-2xl text-stone-100">Giá chạm mức – Telegram báo ngay</h2>
            <p>Đặt ngưỡng cho giá vàng hoặc ngoại tệ, bot kiểm tra <b>mỗi 10 phút</b> và nhắn bạn đúng lúc giá vượt lên hoặc rơi xuống mức đó. Không cần mở web canh giá.</p>
            <ul className="space-y-1 font-mono text-[13px] text-stone-200">
              <li>/canhbao sjc tren 140</li>
              <li>/canhbao nhan duoi 130,5</li>
              <li>/canhbao usd duoi 25.900</li>
              <li>/canhbao xau &gt; 4000</li>
            </ul>
            <div className="flex flex-wrap gap-3 pt-2">
              {link ? <a href={link} target="_blank" rel="noopener noreferrer" className={btn}>Mở bot Telegram</a> : <p className="text-sm text-stone-400">Bot Telegram tạm thời chưa sẵn sàng.</p>}
            </div>
            <p className="text-sm text-stone-400">Vàng nhập theo triệu/lượng (140 = 140 triệu). Xem danh sách: <code>/canhbao</code>, xoá: <code>/xoa &lt;số&gt;</code>. Giá theo PNJ/SJC và Vietcombank – <Link prefetch={false} href="/gia-vang" className="text-accent-200 underline underline-offset-4">giá vàng</Link> · <Link prefetch={false} href="/ty-gia" className="text-accent-200 underline underline-offset-4">tỷ giá</Link>.</p>
          </div>
        </Glass>
        <Glass className="p-6 sm:p-8">
          <div className="relative z-10 space-y-3 text-[15px] leading-relaxed text-stone-300">
            <h2 className="font-display text-2xl text-stone-100">Giá đang theo dõi</h2>
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2">
              {live.map((x) => (
                <div key={x.key} className="contents">
                  <dt className="text-stone-400">{x.label}</dt>
                  <dd className="text-right font-mono text-stone-100">{x.text}</dd>
                </div>
              ))}
            </dl>
            {market?.stale && <p className="text-sm text-amber-200/80">Một số nguồn đang dùng bản dự phòng gần nhất.</p>}
          </div>
        </Glass>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-3">
        <Glass className="p-6">
          <div className="relative z-10 space-y-2 text-[15px] text-stone-300">
            <h3 className="font-display text-xl text-stone-100">Miễn phí</h3>
            <p className="font-mono text-2xl text-stone-100">0đ</p>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              <li>{FREE_LIMIT} cảnh báo “trên / dưới” đang bật</li>
              <li>Bản tin sáng 07:30 (<Link prefetch={false} href="/nhan-tin" className="underline underline-offset-4">/nhan-tin</Link>)</li>
            </ul>
          </div>
        </Glass>
        {ps.map((p) => (
          <Glass key={p.id} className="p-6">
            <div className="relative z-10 space-y-2 text-[15px] text-stone-300">
              <h3 className="font-display text-xl text-stone-100">{p.label}</h3>
              <p className="font-mono text-2xl text-stone-100">{fmtVnd(p.amount)}</p>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                <li>Tối đa {PRO_LIMIT} cảnh báo cùng lúc</li>
                <li>Cảnh báo biến động % (tự đặt lại mốc)</li>
                <li>Mua thêm được cộng dồn thời hạn</li>
              </ul>
            </div>
          </Glass>
        ))}
      </div>

      <Glass className="mt-6 p-6 sm:p-8">
        <div className="relative z-10 space-y-3 text-[15px] leading-relaxed text-stone-300">
          <h2 className="font-display text-2xl text-stone-100">Nâng cấp Pro</h2>
          {bank.configured ? (
            <>
              <ol className="list-decimal space-y-1 pl-5">
                <li>Trong bot gõ <code>/pro</code> và chọn gói – bot gửi <b>mã VietQR</b> đã điền sẵn số tiền và nội dung <code>ATF &lt;mã đơn&gt;</code>.</li>
                <li>Quét mã bằng app ngân hàng bất kỳ (chuyển vào tài khoản {bank.bankName} của {bank.accountName}).</li>
                <li>Bấm “Tôi đã chuyển khoản” – gói được kích hoạt ngay khi xác nhận tiền vào, bot sẽ nhắn bạn.</li>
              </ol>
              {proLink && <a href={proLink} target="_blank" rel="noopener noreferrer" className={btn}>Chọn gói trong Telegram</a>}
              <p className="text-sm text-stone-400">Mã đơn gắn với tài khoản Telegram của bạn nên phải tạo trong bot. Hết hạn không tự trừ tiền; bot nhắc trước 3 ngày.</p>
            </>
          ) : (
            <p>Gói Pro sắp mở – hiện mọi người dùng gói miễn phí.</p>
          )}
        </div>
      </Glass>
    </CinemaShell>
  );
}
