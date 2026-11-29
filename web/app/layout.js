import "./globals.css";

export const metadata = {
  title: "Auto-TF",
  description: "Hello World - Next.js deploy tu dong len Vercel bang GitHub Actions",
};

export default function RootLayout({ children }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
