import Dashboard from "./Dashboard";

export default function Home() {
  const commit = process.env.VERCEL_GIT_COMMIT_SHA || process.env.NEXT_PUBLIC_COMMIT_SHA || "";
  const builtAt = new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

  return (
    <main className="container">
      <section className="hero">
        <p className="badge">Next.js · Vercel · GitHub Actions</p>
        <h1>Hello World 👋</h1>
        <p className="lead">
          Bảng điều khiển các automation. Bấm <strong>Chạy Ngay</strong> để kích hoạt workflow
          trên GitHub Actions mà không cần vào GitHub.
        </p>
      </section>

      <Dashboard />

      <footer>
        Build lúc {builtAt}
        {commit && <> · commit <code>{commit.slice(0, 7)}</code></>}
      </footer>
    </main>
  );
}
