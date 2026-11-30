// Layout chung /cinema + /cinema/[id]: render TRUOC ranh gioi Suspense (loading.js).
// <link rel="preconnect"> (React 19 tu dua len <head>): mo san DNS + TLS toi CDN anh TMDB ngay tu HTML dau
// - poster / backdrop TMDB la anh LCP cua cac trang nay.
export default function CinemaLayout({ children }) {
  return (
    <>
      <link rel="preconnect" href="https://image.tmdb.org" />
      {children}
    </>
  );
}
