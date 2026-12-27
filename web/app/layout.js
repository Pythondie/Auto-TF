import { connection } from "next/server";
import { cookies, headers } from "next/headers";
import { preload } from "react-dom";
import { Suspense } from "react";
import { THEME_COOKIE, normalizeTheme, themeMeta } from "@/lib/themes";
import { OG_IMAGE, SITE_DESCRIPTION, SITE_KEYWORDS, SITE_NAME, SITE_TAGLINE, SITE_URL } from "@/lib/seo";
import { siteVerification } from "@/lib/site-verification";
// Font tu host (public/fonts, chi latin + vietnamese) - khai bao @font-face trong globals.css (fonts.css)
import "./globals.css";
import GothicBackground from "./_components/GothicBackground";
import ThemeBoot from "./_components/ThemeBoot";
import ThemeProvider from "./_theme/ThemeProvider";
import Toaster from "./_ui/Toaster";
import GlobalPalette from "./_components/GlobalPalette";
import PwaBoot from "./_components/PwaBoot";
import TrackBoot from "./_components/TrackBoot";
import IntentPrefetch from "./_components/IntentPrefetch";
import TouchBoot from "./_components/TouchBoot";
import SpaceWallpaper from "./_components/SpaceWallpaper";
import GlassDefs from "./_components/glass/GlassDefs";
import GlassProvider from "./_components/glass/GlassProvider";
import { GLASS_TIER_SCRIPT } from "./_components/glass/tier";
import StoreGuard from "./_components/StoreGuard";
import { STORE_CHANNEL_SCRIPT, STORE_HIDE_CSS } from "@/lib/store-channel";

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${SITE_NAME} · ${SITE_TAGLINE}`, template: `%s · ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  keywords: SITE_KEYWORDS,
  applicationName: SITE_NAME,
  authors: [{ name: SITE_NAME }],
  creator: SITE_NAME,
  category: "technology",
  openGraph: { type: "website", locale: "vi_VN", siteName: SITE_NAME, title: `${SITE_NAME} · ${SITE_TAGLINE}`, description: SITE_DESCRIPTION, images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", title: `${SITE_NAME} · ${SITE_TAGLINE}`, description: SITE_DESCRIPTION, images: [OG_IMAGE.url] },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large" } },
  // PWA: icon / manifest tu app/icon.svg, app/apple-icon.png, app/manifest.js
  appleWebApp: { capable: true, title: "Website của Trọng Đại", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
  // Google Search Console / Bing Webmaster: env GOOGLE_SITE_VERIFICATION / BING_SITE_VERIFICATION (trong -> khong in)
  verification: siteVerification(),
};

async function currentTheme() {
  return normalizeTheme((await cookies()).get(THEME_COOKIE)?.value);
}

export async function generateViewport() {
  const meta = themeMeta(await currentTheme());
  return { themeColor: meta.themeColor, colorScheme: meta.scheme };
}

export default async function RootLayout({ children }) {
  // Render dong moi request: bat buoc de Next.js gan nonce CSP (tu middleware) vao <script>
  await connection();
  const theme = await currentTheme();
  const nonce = (await headers()).get("x-nonce") || undefined;
  // Tai truoc font chu cua theme dang dung (display + noi dung, subset latin) -> chu hien dung font som
  for (const href of themeMeta(theme).preload || []) preload(href, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  return (
    <html lang="vi" data-theme={theme} data-glass-tier="1" suppressHydrationWarning>
      {/* Tang kinh (Liquid Glass) chon TRUOC khi ve -> khong co khung hinh "kinh nang roi nhe" */}
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: GLASS_TIER_SCRIPT }} />
        {/* Ban cua hang (app Microsoft Store / Google Play): an phan cua hang khong cho phep ngay tu khung hinh dau */}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: STORE_CHANNEL_SCRIPT }} />
        <style nonce={nonce} dangerouslySetInnerHTML={{ __html: STORE_HIDE_CSS }} />
      </head>
      {/* Nen chi dat o <html> (lan ra canvas): neu dat o <body>, lop nen -z-10 bi ve DUOI nen body */}
      <body className="min-h-dvh font-sans text-stone-200 antialiased">
        {/* Ban phim / trinh doc man hinh: bo qua nen + Dock, nhay thang toi noi dung chinh */}
        <a href="#noi-dung" className="skip-link">Bỏ qua, tới nội dung chính</a>
        <GothicBackground />
        <GlassDefs />
        <ThemeBoot />
        <ThemeProvider initialTheme={theme}>
          <SpaceWallpaper />
          {children}
          <Toaster />
          <GlobalPalette />
          <PwaBoot />
          {/* Do luong 0 dong, khong cookie (Monetization buoc 1) */}
          <Suspense fallback={null}><TrackBoot /></Suspense>
          <IntentPrefetch />
          <TouchBoot />
          <GlassProvider />
          <StoreGuard />
        </ThemeProvider>
      </body>
    </html>
  );
}
