import { connection } from "next/server";
import "./globals.css";

export const metadata = {
  title: "Auto-TF",
  description: "Hello World - Next.js deploy tu dong len Vercel bang GitHub Actions",
};

export default async function RootLayout({ children }) {
  // Render dong moi request: bat buoc de Next.js gan nonce CSP (tu middleware) vao <script>
  await connection();
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
