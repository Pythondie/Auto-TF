// Trang huong dan tinh cho 1 tien ich (Quẻ sáng, Ngày tốt, AI Viết, Ghi chú) - server component, noi dung that
// render san tu may chu (khong phu thuoc JS). Thu tu: H1 -> gioi thieu ngan + nut "Mở tiện ích" -> noi dung song
// (children, vd. que / lich hom nay) -> Dùng để làm gì -> Cách dùng -> Lưu ý -> FAQ -> Tiện ích liên quan.
// KHONG tu chuyen huong sang /?app=... : nut mo ung dung la lien ket thuong; canonical = duong dan trang nay.
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { CinemaShell } from "../../cinema/_ui/ui";
import JsonLd from "../JsonLd";
import { Faq } from "../tools/ToolPage";
import { buttonClass } from "../../_ui/Button";
import { SITE_NAME, SITE_URL } from "@/lib/seo";
import { appHref, relatedLinks } from "@/lib/guides";
import { toolPageLd } from "@/lib/tool-pages";
import { faqLd } from "@/lib/tools/ld";
import { routeByPath } from "@/lib/app-routes";
import Desktop from "../../_desktop/Desktop";
import OpenAppLink from "../../_desktop/OpenAppLink";

export const H2 = "font-heading text-3xl font-semibold text-stone-100";
const CARD = "rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3";

/**
 * guide: phan tu GUIDES (lib/guides). intro: 1-2 cau. uses: [{ title, text }]. steps: [string]. notes: [string].
 * faq: [{ q, a }]. related: duong dan cac trang lien quan. icon: lucide icon cho nut mo. disclaimer: dong cuoi trang.
 */
export default function GuidePage(props) {
  // Trang co duong dan dep cua ung dung (P0-3: /ngay-tot, /que-sang, /ai-viet, /ghi-chu): boc Desktop -> mo trang la
  // mo luon cua so ung dung (Dock + Back + dong bo URL); noi dung huong dan van render tu may chu ben duoi cho SEO.
  const page = <GuideContent {...props} />;
  return routeByPath(props.guide.path) ? <Desktop>{page}</Desktop> : page;
}

function GuideContent({ guide, description, intro, icon: Icon, uses, steps, notes = [], faq = [], related = [], features = [], category = "UtilitiesApplication", disclaimer = "", children }) {
  const href = appHref(guide);
  const ld = toolPageLd({ siteUrl: SITE_URL, siteName: SITE_NAME, path: guide.path, name: guide.name, description, appPath: href, category, features });
  const links = relatedLinks(related, guide.path);
  return (
    <CinemaShell kicker={`${SITE_NAME} · Hướng dẫn`} title={guide.name} serif>
      <JsonLd data={faq.length ? [...ld, faqLd(faq)] : ld} />

      <div className="max-w-3xl">
        <p className="text-lg leading-relaxed text-stone-300">{intro}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <OpenAppLink app={guide.app} tab={guide.tab} href={href} className={buttonClass({ variant: "primary" })} data-testid="guide-open">
            {Icon && <Icon className="size-4" aria-hidden="true" />} Mở tiện ích
          </OpenAppLink>
        </div>
      </div>

      {children}

      <section className="mt-12" aria-labelledby="dung-h">
        <h2 id="dung-h" className={H2}>Dùng để làm gì</h2>
        <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {uses.map((u) => (
            <li key={u.title} className={CARD}>
              <h3 className="font-medium text-stone-100">{u.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-stone-300">{u.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-12" aria-labelledby="cach-h">
        <h2 id="cach-h" className={H2}>Cách dùng</h2>
        <ol className="mt-4 max-w-3xl space-y-3">
          {steps.map((s, i) => (
            <li key={s} className="flex gap-3 text-base leading-relaxed text-stone-300">
              <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full border border-white/15 font-mono text-xs text-stone-200">{i + 1}</span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
        <div className="mt-6">
          <OpenAppLink app={guide.app} tab={guide.tab} href={href} className={buttonClass({ variant: "secondary" })}>
            {Icon && <Icon className="size-4" aria-hidden="true" />} Mở {guide.name}
          </OpenAppLink>
        </div>
      </section>

      {notes.length > 0 && (
        <section className="cv-auto mt-12" aria-labelledby="luuy-h">
          <h2 id="luuy-h" className={H2}>Lưu ý</h2>
          <ul className="mt-4 max-w-3xl list-disc space-y-2 pl-5 text-sm leading-relaxed text-stone-300 marker:text-stone-500">
            {notes.map((n) => <li key={n}>{n}</li>)}
          </ul>
        </section>
      )}

      {faq.length > 0 && (
        <section className="mt-12 max-w-3xl" aria-labelledby="faq-h">
          <h2 id="faq-h" className={H2}>Câu hỏi thường gặp</h2>
          <Faq items={faq} />
        </section>
      )}

      {links.length > 0 && (
        <section className="mt-12" aria-labelledby="lienquan-h">
          <h2 id="lienquan-h" className={H2}>Tiện ích liên quan</h2>
          <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {links.map((l) => (
              <li key={l.path}>
                <Link href={l.path} prefetch={false} className="lg lg-flat lg-i group flex h-full min-h-11 items-start gap-3 rounded-[var(--glass-radius)] p-4">
                  <ArrowUpRight className="mt-0.5 size-4 shrink-0 text-accent-300" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block font-medium text-stone-100 group-hover:text-accent-100">{l.name}</span>
                    <span className="mt-0.5 block text-sm leading-snug text-stone-400">{l.short}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {disclaimer && <p className="mt-10 max-w-3xl text-xs leading-relaxed text-stone-500">{disclaimer}</p>}
    </CinemaShell>
  );
}
