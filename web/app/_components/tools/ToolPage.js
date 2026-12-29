// Trang cong cu SEO (Phase 2 §2.2) - noi dung lay tu lib/tools/registry, cong cu that truyen vao qua children
// (DUNG component trong cua so Sanh, khong viet lai logic). Thu tu bat buoc:
//   h1 -> mo ta 80-120 chu -> CONG CU (GlassPanel) -> Huong dan 3-5 buoc -> giai thich -> FAQ 5-8 -> Cong cu lien quan
// + JSON-LD WebApplication + FAQPage + BreadcrumbList. Moi chu deu render tu server (khong phu thuoc JS).
import Link from "next/link";
import { ArrowUpRight, BellRing, Calculator, CalendarDays, Coins, FileText, Image as ImageIcon, Landmark, Ruler } from "lucide-react";
import { GlassPanel } from "../glass";
import JsonLd from "../JsonLd";
import ToolShell from "./ToolShell";
import { SITE_NAME, SITE_URL } from "@/lib/seo";
import { clusterById, relatedLinks, toolBySlug } from "@/lib/tools/registry";
import { toolLd } from "@/lib/tools/ld";
import FinanceOffers from "../finance/FinanceOffers";
import { routeByPath } from "@/lib/app-routes";
import Desktop from "../../_desktop/Desktop";
import OpenAppLink from "../../_desktop/OpenAppLink";

export const TOOL_ICONS = { coins: Coins, landmark: Landmark, ruler: Ruler, calculator: Calculator, image: ImageIcon, file: FileText, bell: BellRing, calendar: CalendarDays };

/** The lien ket mat dac (danh sach -> khong backdrop-filter, §1.12). */
export function LinkCard({ href, label, note, icon }) {
  const Icon = TOOL_ICONS[icon] || ArrowUpRight;
  return (
    <li>
      <Link href={href} prefetch={false}
        className="lg lg-flat lg-i group flex h-full min-h-11 items-start gap-3 rounded-[var(--glass-radius)] p-4 text-left"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.04]">
          <Icon className="size-4 text-accent-300" aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block font-medium text-stone-100 group-hover:text-accent-100">{label}</span>
          <span className="mt-0.5 block text-sm leading-snug text-stone-400">{note}</span>
        </span>
      </Link>
    </li>
  );
}

export function Faq({ items }) {
  return (
    <ul className="mt-4 space-y-2">
      {items.map((f) => (
        <li key={f.q}>
          <details className="lg lg-flat group rounded-[var(--glass-radius)] px-4 py-1 [&_summary::-webkit-details-marker]:hidden">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 py-2">
              <h3 className="text-base font-medium text-stone-100">{f.q}</h3>
              <span aria-hidden="true" className="text-lg text-stone-400 transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="pb-3 text-sm leading-relaxed text-stone-300">{f.a}</p>
          </details>
        </li>
      ))}
    </ul>
  );
}

const H2 = "font-display text-2xl text-stone-100";

export default function ToolPage(props) {
  // /gia-vang, /ty-gia (P0-3): boc Desktop -> nut "Mở dạng cửa sổ" mo cua so Giá vàng / Tỷ giá tai cho.
  // Vao thang trang KHONG tu mo cua so (Task 57): H1 + bang gia render tu may chu + CTA hien truoc (SEO / khong JS).
  const r = routeByPath(`/${props.slug}`);
  const page = <ToolContent {...props} route={r} />;
  return r ? <Desktop>{page}</Desktop> : page;
}

function ToolContent({ slug, children, aside = null, route = null }) {
  const tool = toolBySlug(slug);
  if (!tool) throw new Error(`thieu cong cu ${slug} trong registry`);
  const cluster = clusterById(tool.cluster);
  return (
    <ToolShell
      kicker={`${SITE_NAME} · ${cluster.name}`}
      title={tool.h1}
      crumbs={[{ name: cluster.name, href: cluster.path }, { name: tool.name }]}
    >
      <JsonLd data={toolLd(tool, cluster, SITE_URL)} />

      <div className="max-w-3xl">
        <p className="text-lg leading-relaxed text-stone-300" data-testid="tool-intro">{tool.intro}</p>
        <p className="mt-4">
          <OpenAppLink app={route?.app} tab={route?.tab} href={tool.appHref} data-testid="tool-open" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-accent-200 underline-offset-4 hover:text-accent-100 hover:underline">
            Mở dạng cửa sổ trên Sảnh <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </OpenAppLink>
        </p>
      </div>

      <GlassPanel aria-labelledby="cong-cu-h" className="mt-8 p-3 sm:p-5" data-testid="tool-frame">
        <h2 id="cong-cu-h" className="sr-only">{tool.name}</h2>
        <div className="relative z-10">{children}</div>
      </GlassPanel>

      {aside}

      {/* Uu dai tai chinh (lien ket tiep thi admin dan) - chi cum Tai chinh, khong co uu dai -> khong hien */}
      {tool.cluster === "tai-chinh" && <FinanceOffers />}

      <div className="mt-12 grid max-w-3xl gap-12">
        <section aria-labelledby="huong-dan-h" className="cv-auto">
          <h2 id="huong-dan-h" className={H2}>Hướng dẫn sử dụng</h2>
          <ol className="mt-4 list-decimal space-y-2 pl-5 text-stone-300 marker:text-stone-500">
            {tool.steps.map((s) => <li key={s} className="pl-1 leading-relaxed">{s}</li>)}
          </ol>
        </section>

        <section aria-labelledby="giai-thich-h" className="cv-auto">
          <h2 id="giai-thich-h" className={H2}>{tool.notes.heading}</h2>
          <div className="mt-4 space-y-3 leading-relaxed text-stone-300">
            {tool.notes.paragraphs.map((p) => <p key={p.slice(0, 40)}>{p}</p>)}
          </div>
        </section>

        <section aria-labelledby="faq-h">
          <h2 id="faq-h" className={H2}>Câu hỏi thường gặp</h2>
          <Faq items={tool.faq} />
        </section>
      </div>

      <section aria-labelledby="lien-quan-h" className="mt-12">
        <h2 id="lien-quan-h" className={H2}>Công cụ liên quan</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="tool-related">
          {relatedLinks(tool).map((l) => <LinkCard key={l.href} {...l} />)}
        </ul>
      </section>
    </ToolShell>
  );
}
