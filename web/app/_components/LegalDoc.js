// Khung van ban phap ly (server component, khong JS rieng): muc luc + cac muc danh so + ngay cap nhat.
import Link from "next/link";
import { CinemaShell } from "../cinema/_ui/ui";

export function LegalDoc({ kicker, title, updated, intro, sections, related }) {
  return (
    <CinemaShell kicker={kicker} title={title}>
      <article className="max-w-3xl">
        <p className="font-mono text-xs uppercase tracking-[0.25em] text-stone-500">Cập nhật lần cuối: {updated}</p>
        <div className="mt-5 space-y-3 text-base leading-relaxed text-stone-300">{intro}</div>

        <nav aria-label="Mục lục" className="glass-fill neon-frame mt-8 rounded-panel p-5">
          <p className="text-sm font-semibold text-stone-200">Mục lục</p>
          <ol className="mt-3 grid gap-1 text-sm sm:grid-cols-2">
            {sections.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="inline-flex min-h-9 items-center gap-2 text-stone-400 hover:text-accent-100">
                  <span className="font-mono text-xs text-stone-500">{String(i + 1).padStart(2, "0")}</span>{s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        {sections.map((s, i) => (
          <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="mt-12 scroll-mt-6">
            <h2 id={`${s.id}-h`} className="font-display text-2xl text-stone-100">
              <span className="mr-2 font-mono text-base text-accent-300">{i + 1}.</span>{s.title}
            </h2>
            <div className="legal-body mt-4 space-y-3 leading-relaxed text-stone-300">{s.body}</div>
          </section>
        ))}

        {related && (
          <p className="mt-14 text-sm text-stone-400">
            Xem thêm: <Link href={related.href} prefetch={false} className="text-accent-200 underline underline-offset-4 hover:text-accent-100">{related.label}</Link>
          </p>
        )}
      </article>
    </CinemaShell>
  );
}

/** Danh sach gach dau dong dung chung. */
export const Bullets = ({ items }) => (
  <ul className="list-disc space-y-2 pl-5 marker:text-accent-400">
    {items.map((it, i) => <li key={i}>{it}</li>)}
  </ul>
);

export const B = ({ children }) => <strong className="font-semibold text-stone-100">{children}</strong>;

/** Lien he admin: link bot Telegram neu co, khong thi huong dan chung. */
export function ContactLine({ contact }) {
  return contact
    ? <>nhắn tin cho bot Telegram <a href={contact.url} target="_blank" rel="noopener noreferrer" className="text-accent-200 underline underline-offset-4 hover:text-accent-100">@{contact.telegram}</a> rồi gõ <code className="text-accent-200">/hotro</code> kèm nội dung yêu cầu</>
    : <>nhắn tin cho bot Telegram của Nguyễn Trọng Đại (bot bạn dùng để đăng nhập) rồi gõ <code className="text-accent-200">/hotro</code> kèm nội dung yêu cầu</>;
}
