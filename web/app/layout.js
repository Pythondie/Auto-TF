import { connection } from "next/server";
import "@fontsource-variable/inter";
import "./globals.css";
import AuroraBackground from "./_components/AuroraBackground";

export const metadata = {
  title: "Auto-TF",
  description: "Bảng điều khiển automation — Next.js trên Vercel, chạy bằng GitHub Actions",
};

export const viewport = {
  themeColor: "#05050A",
  colorScheme: "dark",
};

export default async function RootLayout({ children }) {
  // Render dong moi request: bat buoc de Next.js gan nonce CSP (tu middleware) vao <script>
  await connection();
  return (
    <html lang="vi" className="bg-[#05050A]">
      {/* Nen chi dat o <html> (lan ra canvas): neu dat o <body>, lop aurora -z-10 bi ve DUOI nen body */}
      <body className="min-h-dvh font-sans text-white antialiased">
        <AuroraBackground />
        {children}
      </body>
    </html>
  );
}
