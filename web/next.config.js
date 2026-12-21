// @ts-check

/**
 * HTTP security headers ap dung cho MOI response (trang, API, file tinh).
 *
 * Content-Security-Policy:
 *  - Trang HTML: CSP dung NONCE ngau nhien moi request, duoc dat trong middleware.ts.
 *    Next.js App Router can vai <script> inline de khoi dong; nonce cho phep dung cac
 *    script do ma KHONG can 'unsafe-inline' (CSP tinh khong the lam duoc dieu nay).
 *  - API: CSP tinh "khoa chat" ben duoi (API chi tra JSON, khong tai tai nguyen nao).
 */
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  // SAMEORIGIN (thay DENY): iframe cung goc (Tram Game) hop le; trinh duyet hien dai uu tien CSP frame-ancestors (trang: 'none')
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
];

const apiCsp = [
  "default-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

// Duong dan anh nen (doc tu lib/wallpapers.js - 1 nguon duy nhat, khong can import ESM vao file CommonJS nay)
const WALLPAPER_PATHS = [...require("node:fs").readFileSync(require("node:path").join(__dirname, "lib/wallpapers.js"), "utf8")
  .matchAll(/https:\/\/wallpaperaccess\.com(\/full\/\d+\.(?:jpg|png))/g)].map((m) => m[1]);

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false, // an header "X-Powered-By: Next.js"
  compress: true, // gzip cho next start (tren Vercel: edge tu nen brotli / gzip)
  experimental: {
    // Chi bundle icon / ham thuc su dung (lucide-react co ~1.500 icon) - giam JS tai lan dau
    optimizePackageImports: ["lucide-react", "framer-motion"],
  },
  productionBrowserSourceMaps: false, // khong public source map
  // Thu vien chi chay phia server (proxy che do doc): de Node nap truc tiep, khong bundle
  serverExternalPackages: ["undici", "linkedom", "@mozilla/readability"],

  // Anh nen toi gian 4K (WallpaperAccess): Vercel tai anh goc 1 lan, thu nho + doi WebP theo man hinh, cache lau
  // (anh khong bao gio doi) -> trinh duyet chi nhan ~200-400 KB thay vi file goc 3-20 MB.
  // Chi dung DUNG cac file trong lib/wallpapers.js + it kich thuoc -> /_next/image (khong qua middleware / rate limit)
  // khong the bi dung lam proxy anh tuy y hay dot quota bien doi anh bang hang tram to hop url x w x q.
  images: {
    remotePatterns: WALLPAPER_PATHS.map((pathname) => ({ protocol: "https", hostname: "wallpaperaccess.com", pathname })),
    deviceSizes: [640, 1080, 1920, 2048, 3840],
    imageSizes: [256],
    formats: ["image/avif", "image/webp"], // AVIF nhe hon WebP ~30-40% cung chat luong (ma hoa 1 lan, cache 31 ngay)
    qualities: [60, 75], // Next 16 chi cho phep cac muc chat luong khai bao (60 = thumbnail, 75 = anh nen)
    minimumCacheTTL: 2678400, // 31 ngay
  },

  // Gia tri KHONG bi mat, duoc nhung luc build (thoi diem build hien o footer)
  env: {
    // Moc kiem thu loi (app/_lib/e2e.js): luon nhung gia tri -> ban production loai bo hoan toan code kiem thu
    NEXT_PUBLIC_E2E: process.env.NEXT_PUBLIC_E2E === "1" ? "1" : "0",
    BUILD_TIME: new Date().toISOString(),
  },

  // Goi VIP da bo: /pricing cu -> trang Quyen gop (giu link cu trong bot / bookmark)
  async redirects() {
    return [
      { source: "/pricing", destination: "/quyen-gop", permanent: true },
      // Ten tieng Viet cu / de nho cua Rap phim -> trang that /cinema (308, giu query)
      { source: "/rap-phim", destination: "/cinema", permanent: true },
    ];
  },

  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // API: khong lap chi muc (thay cho dong Disallow: /api/ trong robots.txt - khong liet ke duong dan noi bo cong khai)
      { source: "/api/:path*", headers: [{ key: "Content-Security-Policy", value: apiCsp }, { key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      // Service worker: trinh duyet luon kiem tra ban moi (khong cache), pham vi toan trang
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, max-age=0" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Service-Worker-Allowed", value: "/" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'; connect-src 'self'" },
        ],
      },
      // Iframe Tram Game (sandbox): chi trang cung ten mien duoc nhung (CSP rieng do route dat: frame-ancestors 'self')
      { source: "/arcade/play", headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }, { key: "Cache-Control", value: "no-store" }] },
      // App Android Ẩn danh (deploy.yml dat file vao public/tai-ve/): tai ve dung loai file, luon kiem tra ban moi
      {
        source: "/tai-ve/:file([A-Za-z0-9._-]+\\.apk)",
        headers: [
          { key: "Content-Type", value: "application/vnd.android.package-archive" },
          { key: "Content-Disposition", value: "attachment" },
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
          { key: "X-Robots-Tag", value: "noindex" },
        ],
      },
      { source: "/icons/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }] },
      // Icon + manifest PWA: cho trang / cong cu khac goc doc duoc (PWABuilder, Partner Center, xem truoc cua cua hang).
      // Mac dinh CORP same-origin (o tren) chan <img> / fetch khac goc -> PWABuilder hien icon mac dinh thay icon that.
      // File tinh cong khai, khong cookie / du lieu rieng -> cross-origin + CORS * an toan. (Khai bao SAU -> ghi de.)
      {
        source: "/:file(icons/[A-Za-z0-9._-]+\\.png|screenshots/[A-Za-z0-9._-]+\\.webp|manifest\\.webmanifest|store\\.webmanifest|tarot\\.webmanifest)",
        headers: [
          { key: "Cross-Origin-Resource-Policy", value: "cross-origin" },
          { key: "Access-Control-Allow-Origin", value: "*" },
        ],
      },
      // Font tu host (ten file khong hash -> 30 ngay + SWR thay vi immutable)
      // The README GitHub profile: camo (GitHub) tai cheo goc
      { source: "/gh-card/:path*", headers: [{ key: "Cross-Origin-Resource-Policy", value: "cross-origin" }] },
      { source: "/fonts/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=604800" }] },
      // Texture hinh nen vu tru (Trai Dat NASA Blue / Black Marble) - doi noi dung thi doi ten file
      { source: "/space/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=604800" }] },
      // Anh Tarot (78 la RWS, mat sau, ban tay) - tinh, doi ten khi thay
      { source: "/tarot/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=604800" }] },
      // Moi API mac dinh no-store; RIENG metadata phim (movies/*), daily-quote, /api/sync?scope=public va du lieu
      // cong khai v5 (/api/data/*, /api/market: s-maxage theo lib/data/ttl.ts) tu dat Cache-Control (CDN cache)
      {
        source: "/api/:path((?!sync$|movies$|movies/|daily-quote$|data/|market$).*)",
        headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }],
      },
      {
        source: "/api/sync",
        missing: [{ type: "query", key: "scope", value: "public" }],
        headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }],
      },
    ];
  },
};

module.exports = nextConfig;
