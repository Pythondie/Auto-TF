// /phim/[slug] - xem phim: player (trai, 16/9) + thong tin (phai) tren desktop; player tren cung o dien thoai.
// SEO: generateMetadata (title, description, canonical, openGraph anh = poster) + JSON-LD Movie.
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, CloudOff } from "lucide-react";
import { CinemaShell } from "../../cinema/_ui/ui";
import JsonLd from "../../_components/JsonLd";
import PhimPlayer from "../_ui/PhimPlayer";
import Description from "../_ui/Description";
import RetryButton from "../_ui/RetryButton";
import { getDetail } from "@/lib/phim/data";
import { ERROR_MESSAGE, toPhimError } from "@/lib/phim/upstream";
import { SITE_NAME, SITE_URL } from "@/lib/seo";
import type { PhimDetail } from "@/lib/phim/types";

type Params = Promise<{ slug: string }>;

const snippet = (d: PhimDetail): string => {
  const base = d.description.replace(/\s+/g, " ").trim();
  const text = base || `Xem phim ${d.title}${d.year ? ` (${d.year})` : ""} trực tuyến trên ${SITE_NAME}.`;
  return text.length > 160 ? `${text.slice(0, 157).replace(/\s+\S*$/, "")}…` : text;
};

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const path = `/phim/${slug}`;
  try {
    const d = await getDetail(slug);
    const title = d.year ? `${d.title} (${d.year})` : d.title;
    const description = snippet(d);
    return {
      title,
      description,
      alternates: { canonical: path },
      openGraph: { title: `${title} · ${SITE_NAME}`, description, url: path, siteName: SITE_NAME, locale: "vi_VN", type: "video.movie", images: d.poster ? [{ url: d.poster, alt: `Poster ${d.title}` }] : undefined },
      twitter: { card: "summary_large_image", title: `${title} · ${SITE_NAME}`, description, images: d.poster ? [d.poster] : undefined },
    };
  } catch {
    return { title: "Phim", alternates: { canonical: path }, robots: { index: false, follow: true } };
  }
}

function movieLd(d: PhimDetail) {
  return {
    "@context": "https://schema.org",
    "@type": "Movie",
    name: d.title,
    url: `${SITE_URL}/phim/${d.slug}`,
    ...(d.poster ? { image: d.poster } : {}),
    ...(d.description ? { description: snippet(d) } : {}),
    ...(d.year ? { datePublished: String(d.year) } : {}),
    ...(d.genres.length ? { genre: d.genres } : {}),
    ...(d.director ? { director: { "@type": "Person", name: d.director } } : {}),
    ...(d.cast.length ? { actor: d.cast.map((name) => ({ "@type": "Person", name })) } : {}),
    ...(d.countries.length ? { countryOfOrigin: d.countries.map((name) => ({ "@type": "Country", name })) } : {}),
  };
}

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium uppercase tracking-wider text-stone-400">{label}</dt>
      <dd className="mt-1 break-words text-sm text-stone-200">{children}</dd>
    </div>
  );
}

const BADGE = "rounded-md border border-white/12 bg-white/[0.06] px-2 py-1 font-mono text-xs text-stone-100";
const TAG = "rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-stone-200";

const backLink = (
  <Link href="/phim" prefetch={false} className="inline-flex min-h-11 items-center gap-2 rounded-control border border-white/10 bg-white/[0.03] px-3.5 py-1.5 text-sm text-stone-300 outline-none backdrop-blur-md transition hover:text-accent-100 focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
    <ArrowLeft className="size-4" aria-hidden="true" /> Tất cả phim
  </Link>
);

export default async function PhimDetailPage({ params }: { params: Params }) {
  const { slug } = await params;
  let d: PhimDetail;
  try {
    d = await getDetail(slug);
  } catch (err) {
    const e = toPhimError(err);
    const maintenance = e.code === "MAINTENANCE";
    return (
      <CinemaShell actions={backLink} kicker={null} title={null}>
        <div role={maintenance ? "status" : "alert"} className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-6 py-14 text-center">
          <CloudOff className="size-8 text-stone-400" strokeWidth={1.5} aria-hidden="true" />
          <h1 className="font-display text-2xl text-stone-100">{maintenance ? ERROR_MESSAGE.MAINTENANCE : "Chưa mở được phim này"}</h1>
          {!maintenance && <p className="max-w-sm text-sm leading-relaxed text-stone-300">{ERROR_MESSAGE[e.code]}</p>}
          <div className="mt-1 flex flex-wrap justify-center gap-2">
            {!maintenance && <RetryButton />}
            <Link href="/phim" className="inline-flex min-h-10 items-center rounded-xl border border-white/10 bg-white/[0.04] px-3 text-sm text-stone-200 outline-none hover:border-white/25 focus-visible:ring-2 focus-visible:ring-[var(--ring)]">{maintenance ? "Về trang Phim" : "Xem phim khác"}</Link>
          </div>
        </div>
      </CinemaShell>
    );
  }

  return (
    <CinemaShell actions={backLink} kicker={null} title={null}>
      <JsonLd data={movieLd(d)} />
      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0">
          <Suspense fallback={<div className="aspect-video w-full rounded-2xl border border-white/10 bg-black" />}>
            <PhimPlayer servers={d.servers} title={d.title} />
          </Suspense>
        </div>

        <article className="flex min-w-0 flex-col gap-5">
          <header className="flex min-w-0 gap-4">
            {d.poster ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={d.poster} alt={`Poster ${d.title}`} width={96} height={144} decoding="async" referrerPolicy="no-referrer"
                className="h-36 w-24 shrink-0 rounded-xl border border-white/10 bg-ink-900 object-cover" />
            ) : null}
            <div className="min-w-0">
              <h1 className="break-words font-display text-2xl font-semibold leading-tight text-stone-50 sm:text-3xl">{d.title}</h1>
              {d.originalTitle && <p className="mt-1 truncate text-sm text-stone-400">{d.originalTitle}</p>}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {d.year ? <span className={BADGE}>{d.year}</span> : null}
                {d.duration && <span className={BADGE}>{d.duration}</span>}
                {d.quality && <span className={BADGE}>{d.quality}</span>}
              </div>
            </div>
          </header>

          {d.genres.length > 0 && (
            <ul aria-label="Thể loại" className="flex flex-wrap gap-1.5">
              {d.genres.map((g) => <li key={g} className={TAG}>{g}</li>)}
            </ul>
          )}

          <Description text={d.description} />

          <dl className="grid min-w-0 grid-cols-1 gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 sm:grid-cols-2 lg:grid-cols-1">
            {d.director && <Meta label="Đạo diễn">{d.director}</Meta>}
            {d.countries.length > 0 && <Meta label="Quốc gia">{d.countries.join(", ")}</Meta>}
            {d.cast.length > 0 && <Meta label="Diễn viên">{d.cast.join(", ")}</Meta>}
            {d.servers.length > 0 && <Meta label="Số tập">{d.episodes.length > 1 ? `${d.episodes.length} tập` : "Phim lẻ"}</Meta>}
          </dl>
        </article>
      </div>
    </CinemaShell>
  );
}
