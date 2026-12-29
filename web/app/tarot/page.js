// /tarot - trang "Boi bai Tarot" (SEO, noi dung that tu server) va CUNG LA app "Tarot Oi" tren cua hang:
// app mo /tarot?ch=tarot (lib/store-channel.js) -> chi trang nay + chinh sach / dieu khoan, moi lien ket khac bi an.
// <link rel="manifest"> tro /tarot.webmanifest -> cai PWA tu trang nay / PWABuilder (Microsoft Store) ra dung app Tarot.
// Cong cu rut bai (TarotTool -> TarotReader, chi render tren trinh duyet); 78 la + giai nghia render tu server cho SEO.
import { ArrowUpRight, Layers, Sparkles } from "lucide-react";
import { CinemaShell } from "../cinema/_ui/ui";
import JsonLd from "../_components/JsonLd";
import TarotTool from "./TarotTool";
import RelatedLinks from "../_components/guide/RelatedLinks";
import { DECK, SPREADS, SUITS } from "@/lib/tarot";
import { pageMeta, SITE_NAME, SITE_URL } from "@/lib/seo";
import { PAGE_SEO } from "@/lib/page-seo";
import { toolPageLd } from "@/lib/tool-pages";
import { TAROT_HOME } from "@/lib/store-channel";
import { routeByPath } from "@/lib/app-routes";
import Desktop from "../_desktop/Desktop";
import OpenAppLink from "../_desktop/OpenAppLink";

const PATH = TAROT_HOME;
// /tarot la duong dan dep cua cua so Huyen hoc · Tarot (lib/app-routes) - boc Desktop nhu /gia-vang, /que-sang... (Task 57):
// mo cua so Tarot tren Sanh -> URL /tarot; tai lai / Back / chia se lien ket van ra DUNG trang nay (co Desktop), nut
// "Mở dạng cửa sổ" mo cua so tai cho. Vao thang trang KHONG tu mo cua so (noi dung SEO + cong cu rut bai hien truoc).
const ROUTE = routeByPath(PATH);
const SPREAD_COUNT = Object.keys(SPREADS).length;
const DESCRIPTION = `Bói bài Tarot online miễn phí: rút bài từ bộ 78 lá Rider–Waite, ${SPREAD_COUNT} kiểu trải (1 lá, Có / Không, tình yêu, sự nghiệp, Celtic Cross…), giải nghĩa từng lá, AI luận giải theo câu hỏi của bạn và lá bài mỗi ngày.`;

export const metadata = {
  ...pageMeta({ ...PAGE_SEO["/tarot"], path: PATH }),
  manifest: "/tarot.webmanifest",
  appleWebApp: { capable: true, title: "Tarot Ơi", statusBarStyle: "black-translucent" },
};
// JSON-LD can nonce CSP -> render theo request
export const dynamic = "force-dynamic";

const FEATURES = [
  "Bộ 78 lá Rider–Waite (Ẩn Chính + Ẩn Phụ), lá xuôi và lá ngược",
  `${SPREAD_COUNT} kiểu trải: 1 lá, Có / Không, 3 lá, tình yêu, sự nghiệp, Móng ngựa, Celtic Cross`,
  "Giải nghĩa từng lá theo vị trí: tình cảm, công việc, lời khuyên",
  "AI luận giải theo câu hỏi (có giới hạn lượt mỗi ngày)",
  "Lá bài hôm nay – mỗi ngày một thông điệp",
  "Lịch sử 20 lần rút gần nhất, lưu trên máy bạn",
];

const FAQ = [
  ["Bói bài Tarot có chính xác không?", "Tarot là công cụ để suy ngẫm và nhìn lại vấn đề từ góc khác, không phải lời tiên đoán chắc chắn. Hãy xem kết quả như một gợi ý tham khảo; quyết định quan trọng về sức khoẻ, pháp lý, tiền bạc nên hỏi người có chuyên môn."],
  ["Lá ngược nghĩa là gì?", "Lá ngược thường cho thấy năng lượng của lá đang bị chặn, đến chậm hoặc thể hiện quá đà. Mỗi lá trên trang này đều có nghĩa xuôi và nghĩa ngược."],
  ["Nên đặt câu hỏi như thế nào?", "Câu hỏi mở, tập trung vào bản thân thường cho kết quả hữu ích hơn: “Mình nên làm gì để công việc tháng tới tốt hơn?” thay vì “Bao giờ mình giàu?”. Kiểu “Có / Không” hợp với câu hỏi ngắn, rõ."],
  ["Rút bài có ngẫu nhiên thật không?", "Có. Bộ bài được xáo bằng bộ sinh số ngẫu nhiên an toàn của trình duyệt ngay trên máy bạn; không ai sắp đặt trước kết quả."],
];

const GROUPS = [
  { id: "major", title: "22 lá Ẩn Chính (Major Arcana)", cards: DECK.filter((c) => c.arcana === "major") },
  ...Object.entries(SUITS).map(([id, s]) => ({
    id, title: `14 lá Chất ${s.vi} (${s.en}) – ${s.element}: ${s.domain}`, cards: DECK.filter((c) => c.suit === id),
  })),
];

export default function TarotPage() {
  return <Desktop><TarotContent /></Desktop>;
}

function TarotContent() {
  return (
    <CinemaShell
      kicker={<><span data-ch-hide="tarot">{SITE_NAME} · Tarot</span><span data-ch-only="tarot">Bói bài Tarot · Tình yêu · Công việc</span></>}
      tarotBack={false}
      title={<><span data-ch-hide="tarot">Bói bài Tarot</span><span data-ch-only="tarot">Tarot Ơi</span></>}
      actions={
        <div className="flex items-center gap-1">
          <a href="#rut-bai" className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm text-stone-200 transition-colors hover:bg-white/[0.07] hover:text-accent-100">
            <Sparkles className="size-4" aria-hidden="true" /> Rút bài
          </a>
          <a href="#y-nghia" className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm text-stone-200 transition-colors hover:bg-white/[0.07] hover:text-accent-100">
            <Layers className="size-4" aria-hidden="true" /> 78 lá
          </a>
        </div>
      }
    >
      <JsonLd data={toolPageLd({ siteUrl: SITE_URL, siteName: SITE_NAME, path: PATH, name: "Bói bài Tarot", description: DESCRIPTION, appPath: PATH, category: "EntertainmentApplication", features: FEATURES })} />

      <p className="max-w-3xl text-base leading-relaxed text-stone-300" data-ch-hide="tarot">{DESCRIPTION}</p>
      <p className="max-w-3xl text-base leading-relaxed text-stone-300" data-ch-only="tarot">
        Nghĩ về điều bạn đang băn khoăn, chọn kiểu trải rồi rút bài. Mỗi ngày còn có một lá bài dành riêng cho bạn.
      </p>
      {/* App "Tarot Ơi" (?ch=tarot): lien ket "/?app=..." tu bi an (lib/store-channel) - chi web co cua so Sanh */}
      <p className="mt-3" data-ch-hide="tarot">
        <OpenAppLink app={ROUTE.app} tab={ROUTE.tab} href={`/?app=${ROUTE.app}&tab=${ROUTE.tab}`} data-testid="tarot-open"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm text-accent-200 underline-offset-4 hover:text-accent-100 hover:underline"
        >
          Mở dạng cửa sổ trên Sảnh <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </OpenAppLink>
      </p>

      <section id="rut-bai" aria-label="Rút bài Tarot" className="mt-6 max-w-4xl scroll-mt-24" data-testid="tarot-tool">
        <TarotTool />
      </section>

      <section id="y-nghia" aria-labelledby="y-nghia-h" className="mt-14 max-w-4xl scroll-mt-24">
        <h2 id="y-nghia-h" className="font-display text-2xl text-stone-100">Ý nghĩa 78 lá bài Tarot</h2>
        <p className="mt-2 text-sm leading-relaxed text-stone-400">Nghĩa xuôi và nghĩa ngược của từng lá trong bộ Rider–Waite–Smith (1909). Bấm vào từng nhóm để mở.</p>
        <div className="mt-4 flex flex-col gap-2">
          {GROUPS.map((g, gi) => (
            <details key={g.id} open={gi === 0} className="group rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3" data-testid={`tarot-group-${g.id}`}>
              <summary className="flex min-h-11 cursor-pointer items-center text-base text-amber-100">{g.title}</summary>
              <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {g.cards.map((c) => (
                  <li key={c.id} className="rounded-xl bg-black/25 px-3 py-2.5">
                    <h3 className="text-sm text-stone-100">{c.name} <span className="text-xs italic text-stone-500">{c.en}</span></h3>
                    <p className="mt-1 text-xs leading-relaxed text-stone-300"><b className="font-medium text-emerald-200">Xuôi:</b> {c.keywords.up.join(", ")}. {c.upright}</p>
                    <p className="mt-1 text-xs leading-relaxed text-stone-400"><b className="font-medium text-red-200">Ngược:</b> {c.keywords.rev.join(", ")}. {c.reversed}</p>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </section>

      <section aria-labelledby="hoi-dap-h" className="mt-14 max-w-3xl">
        <h2 id="hoi-dap-h" className="font-display text-2xl text-stone-100">Hỏi đáp</h2>
        <dl className="mt-4 space-y-4">
          {FAQ.map(([q, a]) => (
            <div key={q}>
              <dt className="text-base text-stone-100">{q}</dt>
              <dd className="mt-1 text-sm leading-relaxed text-stone-300">{a}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-8 text-xs leading-relaxed text-stone-500">Kết quả Tarot và lời luận giải của AI chỉ mang tính tham khảo, giải trí; không thay thế tư vấn y tế, pháp lý hay tài chính.</p>
      </section>

      {/* Cung ngu canh huyen hoc (Task 52). App Tarot Ơi (kenh tarot) chi co Tarot -> an */}
      <RelatedLinks paths={["/que-sang", "/ngay-tot", "/tu-vi"]} current={PATH} className="mt-14" data-ch-hide="tarot" />
    </CinemaShell>
  );
}
