import { GitCommitHorizontal, Sparkles } from "lucide-react";
import Dashboard from "./Dashboard";

export default function Home() {
  // Server component: chi doc bien KHONG bi mat. Khong dung tien to NEXT_PUBLIC_ cho bat ky bien nao.
  const commit = process.env.VERCEL_GIT_COMMIT_SHA || "";
  const builtAt = new Date(process.env.BUILD_TIME || Date.now())
    .toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

  return (
    <main className="relative mx-auto w-full max-w-6xl px-5 pb-16 pt-20 sm:px-8 sm:pt-28">
      <section className="mb-16 flex flex-col items-center text-center sm:mb-24">
        {/* Vien thuoc kinh */}
        <p
          className={[
            "inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 py-1.5",
            "text-xs font-medium tracking-wide text-white/60 backdrop-blur-xl",
            "shadow-[inset_0_1px_1px_rgba(255,255,255,0.12),0_8px_24px_-12px_rgba(0,0,0,0.8)]",
            "motion-safe:animate-rise",
          ].join(" ")}
        >
          <Sparkles className="size-3.5 text-violet-300" strokeWidth={2} aria-hidden="true" />
          Next.js · Vercel · GitHub Actions
        </p>

        <h1 className="mt-8 text-6xl font-extralight leading-[0.95] tracking-[-0.045em] motion-safe:animate-rise motion-safe:[animation-delay:80ms] sm:text-8xl lg:text-9xl">
          <span className="text-liquid-silver motion-safe:animate-sheen">Hello World</span>{" "}
          <span
            role="img"
            aria-label="vẫy tay"
            className="inline-block origin-[70%_70%] text-5xl sm:text-7xl motion-safe:animate-wave"
          >
            👋
          </span>
        </h1>

        <p className="mt-7 max-w-xl text-base font-light leading-relaxed text-white/50 motion-safe:animate-rise motion-safe:[animation-delay:160ms] sm:text-lg">
          Bảng điều khiển các automation. Bấm <span className="font-normal text-white/80">Chạy Ngay</span> để
          kích hoạt workflow trên GitHub Actions mà không cần vào GitHub.
        </p>
      </section>

      <Dashboard />

      <footer className="mt-20 flex justify-center">
        <p className="inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-full border border-white/[0.06] bg-white/[0.02] px-4 py-2 text-xs text-white/30 backdrop-blur-xl">
          <span>Build lúc {builtAt}</span>
          {commit && (
            <span className="inline-flex items-center gap-1">
              <GitCommitHorizontal className="size-3.5" strokeWidth={2} aria-hidden="true" />
              <code className="font-mono text-white/45">{commit.slice(0, 7)}</code>
            </span>
          )}
        </p>
      </footer>
    </main>
  );
}
