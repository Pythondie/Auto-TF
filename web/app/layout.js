import { connection } from "next/server";
// Font nhung local (self-host qua /_next/static/media) - khong goi Google Fonts, hop CSP font-src 'self'
import "@fontsource-variable/inter";
import "@fontsource-variable/cormorant-garamond";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import GothicBackground from "./_components/GothicBackground";
import ThemeBoot from "./_components/ThemeBoot";

export const metadata = {
  title: "Tộc vinhuni · Auto-TF",
  description: "Sảnh điều khiển automation — Next.js trên Vercel, chạy bằng GitHub Actions",
  applicationName: "Tộc vinhuni",
  // PWA: icon / manifest tu app/icon.svg, app/apple-icon.png, app/manifest.js
  appleWebApp: { capable: true, title: "Tộc vinhuni", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport = {
  themeColor: "#050406",
  colorScheme: "dark",
};

export default async function RootLayout({ children }) {
  // Render dong moi request: bat buoc de Next.js gan nonce CSP (tu middleware) vao <script>
  await connection();
  return (
    <html lang="vi" className="bg-[#050406]">
      {/* Nen chi dat o <html> (lan ra canvas): neu dat o <body>, lop nen -z-10 bi ve DUOI nen body */}
      <body className="min-h-dvh font-sans text-stone-200 antialiased">
        <GothicBackground />
        <ThemeBoot />
        {children}
      </body>
    </html>
  );
}
