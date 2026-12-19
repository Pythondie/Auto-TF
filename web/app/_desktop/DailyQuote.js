"use client";

// Khoi Daily Quote tren Desktop: quote Dark Gothic cua hom nay tu /api/daily-quote (AI phia server + cache Turso).
//  - Luu ban sao theo ngay trong localStorage -> mo lai trang trong ngay hien ngay, khong goi API.
//  - Server render san quote (initialQuote) neu co ngay -> hien o lan ve dau tien (LCP), khong fade.
//  - Quote tai phia client: fade 200ms bang CSS (khong framer-motion).
import { GlassShellLayers } from "../_components/glass";
import { useEffect, useState } from "react";
import { Feather } from "lucide-react";
import { api } from "../_lib/api";
import { readStore, writeStore } from "../_lib/storage";
import { Skeleton } from "../_ui/Skeleton";

const KEY = "desktop.dailyQuote";
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const OFFLINE = { quote: "Đêm nay mưa vẫn rơi, và ta vẫn thắp nến chờ những điều chưa kể.", author: "Trọng Đại" };

export default function DailyQuote({ initialQuote = null }) {
  const [data, setData] = useState(initialQuote);
  const [fromServer] = useState(Boolean(initialQuote));

  useEffect(() => {
    const date = today();
    if (initialQuote?.quote && initialQuote.date === date && initialQuote.source !== "fallback") {
      writeStore(KEY, initialQuote);
      return undefined;
    }
    const cached = readStore(KEY, null);
    if (cached?.date === date && cached.quote && cached.source !== "fallback") {
      setData(cached);
      return undefined;
    }
    let alive = true;
    api("/api/daily-quote")
      .then((q) => {
        if (!alive || !q?.quote) return;
        const value = { quote: String(q.quote), author: String(q.author || "Vô danh"), date: q.date || date, source: q.source };
        setData(value);
        writeStore(KEY, value);
      })
      .catch(() => alive && setData(cached?.quote ? cached : { ...OFFLINE, date, source: "offline" }));
    return () => { alive = false; };
  }, [initialQuote]);

  return (
    <figure
      data-testid="daily-quote"
      // Cau trich do AI sinh -> an trong ban cua hang (app Diejj134 khong co noi dung AI, xem lib/store-channel.js)
      data-store-hide=""
      // Signature hero: kinh level 3 co khuc xa vien + 2 giot sang troi rat cham ben trong (90-120s, dung khi
      // ra khoi man hinh / tab an; T3 dung yen)
      className="lg-shell lg-3 w-full max-w-md overflow-hidden rounded-[var(--glass-radius-lg)] px-6 pb-6 pt-5 sm:px-7"
    >
      <GlassShellLayers />
      <span aria-hidden="true" className="lg-blob -right-10 -top-16 size-44" />
      <span aria-hidden="true" className="lg-blob -bottom-20 -left-12 size-52" />
      <span aria-hidden="true" className="gold-hairline" />
      <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.34em] text-accent-300/80">
        <Feather className="size-3.5" strokeWidth={1.5} aria-hidden="true" />
        Lời sấm hôm nay
      </p>
      {data ? (
        <div key={data.date + data.quote} className={fromServer && data === initialQuote ? "" : "motion-safe:animate-fade-in"}>
          <blockquote data-testid="daily-quote-text" className="relative mt-4 font-display text-2xl font-light italic leading-snug text-stone-100 sm:text-2xl">
            <span aria-hidden="true" className="absolute -left-3 -top-3 font-display text-5xl not-italic leading-none text-violet-400/30">“</span>
            {data.quote}
          </blockquote>
          <figcaption className="mt-4 flex items-center gap-3 text-xs uppercase tracking-[0.28em] text-stone-400">
            <span aria-hidden="true" className="h-px w-8 bg-gradient-to-r from-accent-300/70 to-transparent" />
            <span data-testid="daily-quote-author">{data.author}</span>
          </figcaption>
        </div>
      ) : (
        <span role="status" className="mt-4 block space-y-2.5">
          <span className="sr-only">Đang tải lời sấm hôm nay…</span>
          <Skeleton className="h-5 w-11/12" />
          <Skeleton className="h-5 w-8/12" />
          <Skeleton className="mt-4 h-3 w-24" />
        </span>
      )}
    </figure>
  );
}
