// /nhan-tin - dang ky ban tin sang (spec v5 Phase 4): Telegram (mien phi, mac dinh) + email (chi hien khi da cau hinh
// Resend). Noi dung + link Telegram render san tu server (khong can JS); form email can JS (header bao mat cua API).
// Ban xem truoc = DUNG ban tin hom nay tu Data Cache (so lieu that, kem nguon trong tung dong).
import Link from "next/link";
import { CinemaShell, Glass } from "../cinema/_ui/ui";
import EmailForm from "./_ui/EmailForm";
import { loadDigest, emailConfigured } from "@/lib/newsletter/server";
import { telegramLink } from "@/lib/newsletter/subscribe";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Bản tin sáng",
  description: "Nhận bản tin sáng miễn phí qua Telegram: giá vàng SJC, tỷ giá USD/VND và lãi suất tiết kiệm cao nhất – tối đa 1 tin mỗi ngày, không quảng cáo, huỷ bất cứ lúc nào.",
  path: "/nhan-tin",
});
export const dynamic = "force-dynamic";

const STATES = {
  "da-xac-nhan": { tone: "ok", text: "Đã xác nhận – bạn sẽ nhận bản tin lúc 07:30 mỗi sáng. Mỗi tin đều có link huỷ." },
  "da-huy": { tone: "info", text: "Đã huỷ – bạn sẽ không nhận bản tin nữa. Có thể đăng ký lại bất cứ lúc nào." },
};

const btn = "inline-flex min-h-11 items-center justify-center rounded-full border border-white/15 bg-white/[0.08] px-5 py-2 text-sm font-medium text-stone-100 transition-colors hover:bg-white/[0.14]";

export default async function NhanTinPage({ searchParams }) {
  const sp = (await searchParams) ?? {};
  const state = STATES[String(sp["trang-thai"] ?? "")] ?? null;
  const [digest, tgLink] = await Promise.all([loadDigest().catch(() => null), telegramLink()]);
  const email = emailConfigured();

  return (
    <CinemaShell kicker="Website của Trọng Đại" title="Bản tin sáng">
      {state && (
        <p role="status" className={`mb-6 rounded-2xl border px-4 py-3 text-sm ${state.tone === "ok" ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-100" : "border-white/15 bg-white/[0.06] text-stone-200"}`}>
          {state.text}
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <Glass className="p-6 sm:p-8">
          <div className="relative z-10 space-y-4 text-[15px] leading-relaxed text-stone-300">
            <h2 className="font-display text-2xl text-stone-100">Mỗi sáng 07:30, một tin gọn</h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>Giá vàng miếng SJC mua/bán và chênh lệch so với hôm trước</li>
              <li>Tỷ giá USD/VND</li>
              <li>Lãi suất tiết kiệm cao nhất đang công bố</li>
            </ul>
            <p>Tối đa 1 tin/ngày, chỉ gửi sau khi bạn bấm xác nhận, không quảng cáo. Mỗi tin có cách huỷ ngay (gõ <code>/huy</code> trong Telegram hoặc bấm link huỷ).</p>
            <div className="flex flex-wrap gap-3 pt-2">
              {tgLink ? (
                <a href={tgLink} target="_blank" rel="noopener noreferrer" className={btn}>Nhận qua Telegram</a>
              ) : (
                <p className="text-sm text-stone-400">Bot Telegram tạm thời chưa sẵn sàng.</p>
              )}
            </div>
            <p className="text-sm text-stone-400">Mở Telegram, bấm <b>Start</b> rồi bấm <b>“Xác nhận nhận tin”</b>. Trong bot: <code>/homnay</code> xem bản hôm nay, <code>/huy</code> ngừng nhận.</p>
            {email ? (
              <EmailForm />
            ) : (
              <p className="text-sm text-stone-500">Bản tin qua email sẽ mở sau. Zalo chưa hỗ trợ.</p>
            )}
          </div>
        </Glass>
        <Glass className="p-6 sm:p-8">
          <div className="relative z-10 space-y-3 text-[15px] leading-relaxed text-stone-300">
            <h2 className="font-display text-2xl text-stone-100">{digest ? `Xem trước: ${digest.title}` : "Xem trước bản tin"}</h2>
            {digest ? (
              <>
                <ul className="space-y-2">
                  {digest.lines.map((l) => <li key={l} className="font-mono text-[13px] text-stone-200">• {l}</li>)}
                </ul>
                {digest.staleNote && <p className="text-sm text-amber-200/80">{digest.staleNote}</p>}
                <p className="text-sm text-stone-400">Chi tiết: <Link prefetch={false} href="/gia-vang/vang-mieng-sjc" className="text-accent-200 underline underline-offset-4">giá vàng miếng SJC</Link> · <Link prefetch={false} href="/ty-gia/usd" className="text-accent-200 underline underline-offset-4">tỷ giá USD</Link> · <Link prefetch={false} href="/lai-suat" className="text-accent-200 underline underline-offset-4">lãi suất</Link></p>
              </>
            ) : (
              <p>Chưa có số liệu – các nguồn đang cập nhật. Vui lòng quay lại sau ít phút.</p>
            )}
          </div>
        </Glass>
      </div>
    </CinemaShell>
  );
}
