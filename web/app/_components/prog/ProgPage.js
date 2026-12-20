// Trang programmatic (spec v5 Phase 3.3) - 9 khoi DUNG thu tu: H1 -> tra loi truc tiep -> bang HTML -> bieu do (>= 7
// diem that) -> phan tich -> huong dan theo loai trang -> FAQ (+ JSON-LD) -> lien ket noi bo -> nguon + gio + mien tru.
// Server component thuan: KHONG them JS client (bieu do la SVG ve san tu server, content-visibility:auto -> trinh duyet
// chi ve khi cuon toi). Dung lai ToolShell / Faq / LinkCard / JsonLd / SourceLine -> khong doi layout, font, mau.
import { GlassPanel } from "../glass";
import JsonLd from "../JsonLd";
import ToolShell from "../tools/ToolShell";
import { Faq, LinkCard } from "../tools/ToolPage";
import { SourceLine, StaleBanner } from "../data/DataStatus";
import TrendChart from "./TrendChart";
import { SITE_NAME, SITE_URL } from "@/lib/seo";
import { DISCLAIMER } from "@/lib/seo/programmatic/common";
import { progLd } from "@/lib/seo/programmatic/ld";
import FinanceOffers from "../finance/FinanceOffers";
import AdSlot from "../ads/AdSlot";
import { adsenseClient, adsenseSlot } from "@/lib/ads";

const H2 = "font-display text-2xl text-stone-100";

export default function ProgPage({ model: m }) {
  const crumbs = m.crumbs.map((c, i) => (i < m.crumbs.length - 1 ? { name: c.name, href: c.path } : { name: c.name }));
  return (
    <ToolShell kicker={m.kicker} title={m.h1} crumbs={crumbs}>
      <JsonLd data={progLd(m, SITE_URL, SITE_NAME)} />

      {/* 2. Tra loi truc tiep */}
      <p className="max-w-3xl text-lg leading-relaxed text-stone-300" data-testid="prog-answer">{m.answer}</p>

      {/* 3. Bang du lieu */}
      <GlassPanel aria-labelledby="bang-h" className="mt-8 p-4 sm:p-6" data-testid="prog-table">
        <div className="relative z-10">
          <h2 id="bang-h" className="text-base font-medium text-stone-100">{m.table.caption}</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-stone-500">
                  {m.table.head.map((h, i) => (
                    <th key={h} scope="col" className={`py-1.5 font-normal ${i ? "pl-3 text-right" : "pr-2"}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {m.table.rows.map((r) => (
                  <tr key={r[0]}>
                    {r.map((c, i) =>
                      i === 0 ? (
                        <th key={i} scope="row" className="py-2 pr-2 text-left font-normal text-stone-200">{c}</th>
                      ) : (
                        <td key={i} className="whitespace-nowrap py-2 pl-3 text-right tabular-nums text-stone-300">{c}</td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {m.table.note && <p className="mt-3 text-xs leading-relaxed text-stone-500">{m.table.note}</p>}
          {m.source.stale && <div className="mt-3"><StaleBanner at={m.source.fetchedAt} /></div>}
        </div>
      </GlassPanel>

      {/* 4. Bieu do (chi khi >= 7 diem that) */}
      {m.chart && (
        <section aria-labelledby="bieu-do-h" className="mt-8 max-w-3xl [content-visibility:auto] [contain-intrinsic-size:auto_320px]">
          <h2 id="bieu-do-h" className={H2}>Biểu đồ 30 ngày</h2>
          <TrendChart chart={m.chart} />
          <p className="mt-2 text-sm leading-relaxed text-stone-400">{m.chart.summary}</p>
        </section>
      )}

      {/* 4b. Uu dai tai chinh (lien ket tiep thi admin dan; khong co -> khong hien) */}
      <FinanceOffers />

      {/* 4c. O quang cao co dinh (chi khi bat ADSENSE_SLOT) */}
      <AdSlot client={adsenseClient()} slot={adsenseSlot()} className="max-w-3xl" />

      <div className="mt-12 grid max-w-3xl gap-12">
        {/* 5. Phan tich tu du lieu */}
        <section aria-labelledby="phan-tich-h">
          <h2 id="phan-tich-h" className={H2}>{m.analysisHeading || "Phân tích hôm nay"}</h2>
          <div className="mt-4 space-y-3 leading-relaxed text-stone-300" data-testid="prog-analysis">
            <p>{m.analysis.join(" ")}</p>
          </div>
        </section>

        {/* 6. Huong dan theo loai trang */}
        <section aria-labelledby="huong-dan-h">
          <h2 id="huong-dan-h" className={H2}>{m.guide.heading}</h2>
          <div className="mt-4 space-y-3 leading-relaxed text-stone-300">
            {m.guide.paragraphs.map((p) => <p key={p.slice(0, 48)}>{p}</p>)}
          </div>
        </section>

        {/* 7. FAQ */}
        <section aria-labelledby="faq-h">
          <h2 id="faq-h" className={H2}>Câu hỏi thường gặp</h2>
          <Faq items={m.faq} />
        </section>
      </div>

      {/* 8. Lien ket noi bo */}
      <section aria-labelledby="lien-quan-h" className="mt-12">
        <h2 id="lien-quan-h" className={H2}>Xem thêm</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="prog-links">
          {[...m.links.same, ...m.links.tools].map((l) => <LinkCard key={l.href} {...l} />)}
        </ul>
      </section>

      {/* 9. Nguon + thoi diem + mien tru */}
      <footer className="mt-10 max-w-3xl space-y-1" data-testid="prog-source">
        <SourceLine sources={m.source.names} at={m.source.fetchedAt} />
        <p className="text-xs leading-relaxed text-stone-500">{DISCLAIMER} Số liệu lấy tự động từ trang công khai của nguồn, không phải lời khuyên đầu tư.</p>
      </footer>
    </ToolShell>
  );
}
