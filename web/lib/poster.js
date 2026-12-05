// Anh poster TMDB vua kich thuoc hien thi (srcset w185 / w342 / w500 + sizes theo luoi poster):
// dien thoai (2 cot, ~180px CSS) tai w342 thay vi w500 -> nhe ~45%, poster LCP ve som hon.
// URL khong phai TMDB (link admin tu dan) -> giu nguyen.
const TMDB = /^https:\/\/image\.tmdb\.org\/t\/p\/(?:w\d+|original)(\/[\w.-]+)$/;
const BASE = "https://image.tmdb.org/t/p";

// Khop luoi PosterCard: grid-cols-2 (gap-4, px-4) -> sm 3 cot -> md 4 -> lg 6 (toi da max-w-7xl)
export const POSTER_SIZES = "(min-width: 1280px) 190px, (min-width: 1024px) calc(16.6vw - 26px), (min-width: 768px) calc(25vw - 28px), (min-width: 640px) calc(33.3vw - 32px), calc(50vw - 24px)";

/** { src, srcSet?, sizes? } cho <img> / preload. */
export function posterSources(url) {
  const m = TMDB.exec(String(url || ""));
  if (!m) return { src: url || null };
  const p = m[1];
  // srcSet + sizes truoc src: trinh duyet chon anh theo srcset ngay, khong tai nham ban src
  return {
    srcSet: `${BASE}/w185${p} 185w, ${BASE}/w342${p} 342w, ${BASE}/w500${p} 500w`,
    sizes: POSTER_SIZES,
    src: `${BASE}/w342${p}`,
  };
}
