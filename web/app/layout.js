import { connection } from "next/server";
import { cookies } from "next/headers";
import { preload } from "react-dom";
import { THEME_COOKIE, normalizeTheme, themeMeta } from "@/lib/themes";
// Font tu host (public/fonts, chi latin + vietnamese) - khai bao @font-face trong globals.css (fonts.css)
import "./globals.css";
import GothicBackground from "./_components/GothicBackground";
import ThemeBoot from "./_components/ThemeBoot";
import ThemeProvider from "./_theme/ThemeProvider";
import Toaster from "./_ui/Toaster";
import GlobalPalette from "./_components/GlobalPalette";

export const metadata = {
  title: "Tộc vinhuni · Auto-TF",
  description: "Sảnh điều khiển automation — Next.js trên Vercel, chạy bằng GitHub Actions",
  applicationName: "Tộc vinhuni",
  // PWA: icon / manifest tu app/icon.svg, app/apple-icon.png, app/manifest.js
  appleWebApp: { capable: true, title: "Tộc vinhuni", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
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
  // Tai truoc font chu cua theme dang dung (display + noi dung, subset latin) -> chu hien dung font som
  for (const href of themeMeta(theme).preload || []) preload(href, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  return (
    <html lang="vi" data-theme={theme}>
      {/* Nen chi dat o <html> (lan ra canvas): neu dat o <body>, lop nen -z-10 bi ve DUOI nen body */}
      <body className="min-h-dvh font-sans text-stone-200 antialiased">
        {/* Ban phim / trinh doc man hinh: bo qua nen + Dock, nhay thang toi noi dung chinh */}
        <a href="#noi-dung" className="skip-link">Bỏ qua, tới nội dung chính</a>
        <GothicBackground />
        <ThemeBoot />
        <ThemeProvider initialTheme={theme}>
          {children}
          <Toaster />
          <GlobalPalette />
        </ThemeProvider>
      </body>
    </html>
  );
}
