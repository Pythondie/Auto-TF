const automations = [
  { icon: "🎁", name: "Microsoft Rewards Checker", schedule: "22:07 hằng ngày", file: "check_points.py" },
  { icon: "🛍️", name: "Shopee Xu Check-in", schedule: "08:23 hằng ngày", file: "shopee/checkin.py" },
  { icon: "🛡️", name: "OSINT Telegram Bot", schedule: "Chạy tay (Run workflow)", file: "osint_bot.py" },
  { icon: "▲", name: "Website (trang này)", schedule: "Mỗi lần push lên main", file: "web/" },
];

export default function Home() {
  const commit = process.env.VERCEL_GIT_COMMIT_SHA || process.env.NEXT_PUBLIC_COMMIT_SHA || "";
  const builtAt = new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

  return (
    <main className="container">
      <section className="hero">
        <p className="badge">Next.js · Vercel · GitHub Actions</p>
        <h1>Hello World 👋</h1>
        <p className="lead">
          Trang này được build bằng Next.js và tự động deploy lên Vercel mỗi khi có code mới
          trên nhánh <code>main</code>.
        </p>
      </section>

      <section>
        <h2>Các automation trong repo</h2>
        <ul className="grid">
          {automations.map((a) => (
            <li key={a.name} className="card">
              <span className="icon" aria-hidden="true">{a.icon}</span>
              <div>
                <h3>{a.name}</h3>
                <p>{a.schedule}</p>
                <code>{a.file}</code>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <footer>
        Build lúc {builtAt}
        {commit && <> · commit <code>{commit.slice(0, 7)}</code></>}
      </footer>
    </main>
  );
}
