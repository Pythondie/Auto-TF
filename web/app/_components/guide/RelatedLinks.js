// Khoi "Tiện ích liên quan" dung chung (server component): trang huong dan (GuidePage), /tarot, /tu-vi.
// Lien ket that toi trang rieng (crawl duoc, khong phai deep link /?app=) - chi vai tien ich CUNG NGU CANH, khong spam.
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { relatedLinks } from "@/lib/guides";

export const RELATED_H2 = "font-heading text-3xl font-semibold text-stone-100";

/** paths: duong dan theo thu tu uu tien (lib/guides). current: trang hien tai (bo ra). Thuoc tinh khac -> <section>. */
export default function RelatedLinks({ paths, current, className = "mt-12", title = "Tiện ích liên quan", ...rest }) {
  const links = relatedLinks(paths, current);
  if (!links.length) return null;
  return (
    <section className={className} aria-labelledby="lienquan-h" data-testid="related-links" {...rest}>
      <h2 id="lienquan-h" className={RELATED_H2}>{title}</h2>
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
  );
}
