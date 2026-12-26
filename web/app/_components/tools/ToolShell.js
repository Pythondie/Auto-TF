// Khung trang cong cu / trang cum (Phase 2): thanh kinh dinh tren (ve Sanh + duong dan) + 1 <h1> + noi dung + chan trang.
// Cung bo cuc voi CinemaShell (trang /gia-vang, /tu-vi truoc day) -> khong doi layout / spacing / font.
import Link from "next/link";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { GlassNav } from "../glass";
import SiteFooter from "../../_ui/SiteFooter";
import AdLoader from "../ads/AdLoader";

/** crumbs: [{ name, href? }] - muc cuoi la trang hien tai (khong link). */
export default function ToolShell({ kicker, title, crumbs = [], children }) {
  return (
    <>
    <main id="noi-dung" tabIndex={-1} data-touch-scope="" data-dock-pad="" className="outline-none relative mx-auto w-full max-w-7xl px-4 pt-6 sm:px-8 sm:pt-10">
      <GlassNav label="Điều hướng công cụ" className="sticky top-3 z-40 mb-8 flex items-center justify-between gap-3 p-1.5">
        <Link href="/" prefetch={false}
          className="inline-flex min-h-11 items-center gap-2 rounded-full px-3.5 py-1.5 text-sm text-stone-200 transition-colors hover:bg-white/[0.07] hover:text-accent-100"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> Sảnh
        </Link>
        {crumbs.length > 0 && (
          <nav aria-label="Đường dẫn" className="min-w-0">
            <ol className="flex min-w-0 items-center gap-1 pr-2 text-sm text-stone-400">
              {crumbs.map((c, i) => (
                <li key={c.name} className={`flex min-w-0 items-center gap-1 ${i < crumbs.length - 1 ? "max-sm:hidden" : ""}`}>
                  {i > 0 && <ChevronRight className="size-3.5 shrink-0 text-stone-500 max-sm:hidden" aria-hidden="true" />}
                  {c.href ? (
                    <Link href={c.href} prefetch={false} className="inline-flex min-h-11 items-center rounded-full px-2 hover:text-accent-100">{c.name}</Link>
                  ) : (
                    <span aria-current="page" className="truncate px-2 text-stone-200">{c.name}</span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        )}
      </GlassNav>
      <header className="mb-8">
        {kicker && <p className="font-mono text-xs uppercase tracking-[0.4em] text-stone-500">{kicker}</p>}
        <h1 className="mt-3 pb-1 font-display text-5xl font-semibold leading-none tracking-[-0.02em] sm:text-6xl"><span className="text-silver">{title}</span></h1>
        <div aria-hidden="true" className="mt-5 flex max-w-xs items-center gap-3 text-stone-500/70">
          <span className="ornament" /><span className="text-xs">◆</span><span className="ornament reverse" />
        </div>
      </header>
      {children}
      {/* AdSense Auto ads: chi khi bat ADSENSE_CLIENT (lib/ads); kenh app cua hang tu bo qua */}
      <AdLoader />
    </main>
    {/* Chan trang NGOAI <main>: dung landmark contentinfo, khong tinh vao noi dung chinh cua trang (cung le / khoang cach cu) */}
    <div className="mx-auto w-full max-w-7xl px-4 pb-24 sm:px-8">
      <SiteFooter className="mt-16" />
    </div>
    </>
  );
}
