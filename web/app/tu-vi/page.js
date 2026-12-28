// /tu-vi - trang SEO rieng cho cong cu Tu vi (cua so Huyen hoc tren Sanh): lich am + ngay tot / xau HOM NAY
// render san tu server (gio Viet Nam) -> co noi dung that cho cong cu tim kiem, nut mo thang cong cu.
import { CalendarDays, CloudMoon, Coins, HeartHandshake, MoonStar, Sparkles, Sun } from "lucide-react";
import { CinemaShell } from "../cinema/_ui/ui";
import JsonLd from "../_components/JsonLd";
import { buttonClass } from "../_ui/Button";
import { pageMeta, SITE_NAME, SITE_URL } from "@/lib/seo";
import { PAGE_SEO } from "@/lib/page-seo";
import { dayDetail } from "@/lib/ngay-tot";
import { monthCanChi, yearCanChi } from "@/lib/lunar";
import { toolPageLd, vnToday } from "@/lib/tool-pages";

const PATH = "/tu-vi";
const APP = "/?app=huyenhoc&tab=tuvi";
const DESCRIPTION = "Xem tử vi online miễn phí: mệnh nạp âm, con giáp, tam hợp – tứ hành xung, cung phi Bát trạch, hướng và màu hợp mệnh, vận trình hôm nay. Kèm lịch âm, giờ hoàng đạo, tuổi hợp – tuổi xung của ngày.";

export const metadata = pageMeta({ ...PAGE_SEO[PATH], path: PATH });
// Lich am / ngay tot doi theo ngay (gio VN) + JSON-LD can nonce CSP -> render theo request
export const dynamic = "force-dynamic";

const FEATURES = ["Mệnh nạp âm, con giáp", "Tam hợp, tứ hành xung", "Cung phi Bát trạch, hướng tốt – xấu", "Màu và con số hợp mệnh", "Vận trình hôm nay theo tuổi"];
// href: trang rieng (crawl duoc, co huong dan) neu co; con lai mo thang tab trong ung dung Huyen hoc
const MORE = [
  { tab: "tarot", label: "Bói bài Tarot", icon: Sparkles, href: "/tarot" },
  { tab: "ngaytot", label: "Xem ngày tốt", icon: CalendarDays, href: "/ngay-tot" },
  { tab: "quesang", label: "Quẻ sáng", icon: Sun, href: "/que-sang" },
  { tab: "kinhdich", label: "Kinh Dịch", icon: Coins },
  { tab: "hoptuoi", label: "Hợp tuổi", icon: HeartHandshake },
  { tab: "giaimong", label: "Giải mộng", icon: CloudMoon },
];

function Fact({ label, children }) {
  return (
    <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
      <dt className="text-xs text-stone-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-stone-100">{children}</dd>
    </div>
  );
}

export default function TuViPage() {
  const day = dayDetail(vnToday());
  const { solar, lunar } = day;
  const pad = (n) => String(n).padStart(2, "0");
  return (
    <CinemaShell kicker={`${SITE_NAME} · Tử vi`} title="Tử vi">
      <JsonLd data={toolPageLd({ siteUrl: SITE_URL, siteName: SITE_NAME, path: PATH, name: "Tử vi", description: DESCRIPTION, appPath: APP, category: "LifestyleApplication", features: FEATURES })} />

      <div className="max-w-3xl">
        <p className="text-lg leading-relaxed text-stone-300">{DESCRIPTION}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href={APP} className={buttonClass({ variant: "primary" })} data-testid="tuvi-open">
            <MoonStar className="size-4" aria-hidden="true" /> Xem tử vi của bạn
          </a>
        </div>
      </div>

      <section className="mt-10" aria-labelledby="lich-h">
        <h2 id="lich-h" className="font-display text-2xl text-stone-100">
          Lịch âm hôm nay · {solar.weekday}, {pad(solar.d)}/{pad(solar.m)}/{solar.y}
        </h2>
        <dl className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3" data-testid="tuvi-today">
          <Fact label="Âm lịch">{lunar.day}/{lunar.month}{lunar.leap ? " (nhuận)" : ""} năm {yearCanChi(lunar.year)}</Fact>
          <Fact label="Ngày · Tháng">Ngày {day.canChi} · Tháng {monthCanChi(lunar.month, lunar.year)}</Fact>
          <Fact label="Nạp âm ngày">{day.napAm.name}</Fact>
          <Fact label="Hoàng đạo / Hắc đạo">{day.than.good ? "Hoàng đạo" : "Hắc đạo"} {day.than.name}</Fact>
          <Fact label="Trực · Sao">Trực {day.truc.name} · Sao {day.sao.name}</Fact>
          <Fact label="Tiết khí">{day.term}</Fact>
          <Fact label="Giờ hoàng đạo">{day.goodHours.map((h) => `${h.chi} (${h.hours})`).join(", ")}</Fact>
          <Fact label="Tuổi hợp · Tuổi xung">{day.ageMatch.join(", ")} · {day.ageClash.join(", ") || "–"}</Fact>
          <Fact label="Hỷ thần · Tài thần">{day.hyThan} · {day.taiThan}</Fact>
        </dl>
      </section>

      <section className="mt-10" aria-labelledby="tinhnang-h">
        <h2 id="tinhnang-h" className="font-display text-2xl text-stone-100">Tử vi có gì</h2>
        <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <li key={f} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-sm text-stone-200">{f}</li>
          ))}
        </ul>
      </section>

      <section className="mt-10" aria-labelledby="khac-h">
        <h2 id="khac-h" className="font-display text-2xl text-stone-100">Cùng nhóm Huyền học</h2>
        <ul className="mt-4 flex flex-wrap gap-2">
          {MORE.map(({ tab, label, icon: Icon, href }) => (
            <li key={tab}>
              { }
              <a href={href || `/?app=huyenhoc&tab=${tab}`} className={buttonClass({ variant: "secondary", size: "sm" })} data-testid={`tuvi-more-${tab}`}>
                <Icon className="size-4" aria-hidden="true" /> {label}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </CinemaShell>
  );
}
