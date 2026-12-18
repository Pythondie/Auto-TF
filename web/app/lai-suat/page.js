// /lai-suat - trang muc cho nhom lai suat (dich cua breadcrumb /lai-suat/[ngan-hang]). Chi bang tong hop + lien ket
// toi trang ngan hang / ky han (registry). Da tu quyet: noindex + ngoai sitemap - trang so sanh lai suat la muc Uu tien 2
// cua spec 3.2 (/lai-suat/so-sanh), chi lam khi nhom Uu tien 1 da index.
import ToolShell from "../_components/tools/ToolShell";
import { GlassPanel } from "../_components/glass";
import { LinkCard } from "../_components/tools/ToolPage";
import FinanceOffers from "../_components/finance/FinanceOffers";
import { SourceLine } from "../_components/data/DataStatus";
import { pageMeta } from "@/lib/seo";
import { BANKS, TERMS } from "@/lib/registry/dimensions";
import { programmaticRefs } from "@/lib/registry/programmatic";
import { termRow } from "@/lib/seo/programmatic/interest";
import { pct } from "@/lib/seo/programmatic/common";
import { loadInputs } from "@/lib/seo/programmatic/server";

export const metadata = pageMeta({
  title: "Lãi suất tiết kiệm hôm nay",
  description: "Lãi suất tiết kiệm tại quầy hôm nay của các ngân hàng có biểu công khai, theo kỳ hạn 1, 3, 6, 9, 12 và 24 tháng, kèm trang chi tiết tiền lãi cho từng ngân hàng.",
  path: "/lai-suat",
  index: false,
});
export const dynamic = "force-dynamic";

export default async function LaiSuatPage() {
  const inp = await loadInputs();
  const refs = programmaticRefs(inp).filter((r) => r.group === "lai-suat" && r.pattern === "/lai-suat/[ngan-hang]");
  const banks = refs.map((r) => r.path.split("/")[2]);
  const data = inp.interest?.data ?? null;
  return (
    <ToolShell kicker="Lãi suất · Tài chính" title="Lãi suất tiết kiệm hôm nay" crumbs={[{ name: "Tài chính", href: "/tai-chinh" }, { name: "Lãi suất" }]}>
      <p className="max-w-3xl text-lg leading-relaxed text-stone-300">
        {banks.length
          ? `Lãi suất tiền gửi tiết kiệm tại quầy cho cá nhân, tiền đồng, của ${banks.map((b) => BANKS[b].name).join(" và ")}. Mỗi ngân hàng có trang riêng với bảng đủ kỳ hạn, tiền lãi theo số tiền gửi và so sánh.`
          : "Nguồn đang bảo trì, vui lòng thử lại sau."}
      </p>
      {banks.length > 0 && (
        <GlassPanel aria-labelledby="ls-h" className="mt-8 p-4 sm:p-6">
          <div className="relative z-10">
            <h2 id="ls-h" className="text-base font-medium text-stone-100">Lãi suất theo kỳ hạn (%/năm)</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wider text-stone-500">
                    <th scope="col" className="py-1.5 pr-2 font-normal">Ngân hàng</th>
                    {TERMS.map((t) => <th key={t.slug} scope="col" className="py-1.5 pl-3 text-right font-normal">{t.label}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {banks.map((b) => (
                    <tr key={b}>
                      <th scope="row" className="py-2 pr-2 text-left font-normal text-stone-200">{BANKS[b].name}</th>
                      {TERMS.map((t) => {
                        const r = termRow(b, t.months, data);
                        return <td key={t.slug} className="whitespace-nowrap py-2 pl-3 text-right tabular-nums text-stone-300">{r ? pct(r.rate) : "–"}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3"><SourceLine sources={banks.map((b) => BANKS[b].name)} at={inp.interest?.fetchedAt} /></div>
          </div>
        </GlassPanel>
      )}
      <FinanceOffers />
      <section aria-labelledby="ls-links" className="mt-12">
        <h2 id="ls-links" className="font-display text-2xl text-stone-100">Chi tiết theo ngân hàng</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {banks.map((b) => <LinkCard key={b} href={`/lai-suat/${b}`} label={`Lãi suất ${BANKS[b].name}`} note={BANKS[b].fullName} />)}
          <LinkCard href="/tai-chinh" label="Công cụ tài chính" note="Giá vàng, tỷ giá và các máy tính tiền bạc miễn phí." />
        </ul>
      </section>
    </ToolShell>
  );
}
