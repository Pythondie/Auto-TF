import { GitCommitHorizontal } from "lucide-react";
import { TZ_LABEL, formatDateTime } from "@/lib/schedule";
import Dashboard from "./Dashboard";
import Desktop from "./_desktop/Desktop";

function Ornament() {
  return (
    <div aria-hidden="true" className="flex w-full max-w-sm items-center gap-3 text-stone-500/70">
      <span className="ornament" />
      <span className="text-[10px]">◆</span>
      <span className="size-1.5 rotate-45 border border-stone-500/60" />
      <span className="text-[10px]">◆</span>
      <span className="ornament reverse" />
    </div>
  );
}

export default function Home() {
  // Server component: chi doc bien KHONG bi mat. Khong dung tien to NEXT_PUBLIC_ cho bat ky bien nao.
  const commit = process.env.VERCEL_GIT_COMMIT_SHA || "";
  const builtAt = formatDateTime(process.env.BUILD_TIME || Date.now(), { year: true });

  return (
    <Desktop>
      <main className="relative mx-auto w-full max-w-6xl px-5 pb-36 pt-20 sm:px-8 sm:pt-28">
        <header className="mb-16 flex flex-col items-center text-center sm:mb-20">
          <p className="font-mono text-[11px] uppercase tracking-[0.4em] text-stone-500 motion-safe:animate-rise">
            Auto-TF · Sảnh điều khiển
          </p>

          <h1 className="mt-6 pb-2 font-serif text-7xl font-semibold leading-[0.95] tracking-[-0.02em] motion-safe:animate-rise motion-safe:[animation-delay:80ms] sm:text-8xl lg:text-9xl">
            <span className="text-silver motion-safe:animate-sheen">Tộc vinhuni</span>
          </h1>

          <div className="mt-6 flex w-full justify-center motion-safe:animate-rise motion-safe:[animation-delay:140ms]">
            <Ornament />
          </div>

          <p className="mt-6 max-w-xl text-base font-light leading-relaxed text-stone-400 motion-safe:animate-rise motion-safe:[animation-delay:200ms] sm:text-lg">
            Theo dõi và điều khiển các automation trên GitHub Actions. Lịch chạy hiển thị theo giờ Việt Nam{" "}
            <span className="font-mono text-sm text-stone-300">({TZ_LABEL})</span>. Mở máy tính, trình duyệt, rạp phim
            và short feed từ Dock bên dưới — hoặc nhấn{" "}
            <kbd className="rounded border border-white/10 bg-white/[0.05] px-1.5 font-mono text-xs text-stone-300">Ctrl K</kbd>.
          </p>
        </header>

        <Dashboard />

        <footer className="mt-20 flex justify-center">
          <p className="inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-full border border-white/[0.05] bg-white/[0.02] px-4 py-2 text-xs text-stone-600 backdrop-blur-xl">
            <span>
              Build <span className="font-mono text-stone-500">{builtAt}</span> <span className="font-mono">{TZ_LABEL}</span>
            </span>
            {commit && (
              <span className="inline-flex items-center gap-1">
                <GitCommitHorizontal className="size-3.5" strokeWidth={2} aria-hidden="true" />
                <code className="font-mono text-stone-500">{commit.slice(0, 7)}</code>
              </span>
            )}
          </p>
        </footer>
      </main>
    </Desktop>
  );
}
