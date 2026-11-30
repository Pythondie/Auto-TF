"use client";

// Khoi Daily Quote tren Desktop: quote Dark Gothic cua hom nay tu /api/daily-quote (OpenRouter + cache Turso).
//  - Luu ban sao theo ngay trong localStorage -> mo lai trang trong ngay hien ngay, khong goi API.
//  - Hieu ung fade-in chi chay phia client (phan tu motion chi render sau khi co du lieu -> HTML tu server
//    khong co style inline, hop CSP nonce).
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Feather } from "lucide-react";
import { api } from "../_lib/api";
import { readStore, writeStore } from "../_lib/storage";

const KEY = "desktop.dailyQuote";
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const OFFLINE = { quote: "Đêm nay mưa vẫn rơi, và ta vẫn thắp nến chờ những điều chưa kể.", author: "Tộc vinhuni" };

export default function DailyQuote() {
  const [data, setData] = useState(null);

  useEffect(() => {
    const date = today();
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
  }, []);

  return (
    <figure
      data-testid="daily-quote"
      className="glass-fill neon-frame relative isolate w-full max-w-md overflow-hidden rounded-[26px] px-6 pb-6 pt-5 backdrop-blur-3xl backdrop-saturate-150 sm:px-7"
    >
      <span aria-hidden="true" className="gold-hairline" />
      <span aria-hidden="true" className="pointer-events-none absolute -right-10 -top-16 size-44 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--glow-color)_22%,transparent),transparent_70%)]" />
      <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.34em] text-accent-300/80">
        <Feather className="size-3.5" strokeWidth={1.5} aria-hidden="true" />
        Lời sấm hôm nay
      </p>
      {data ? (
        <motion.div
          key={data.date + data.quote}
          initial={{ opacity: 0, y: 10, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
        >
          <blockquote data-testid="daily-quote-text" className="relative mt-4 font-display text-[1.45rem] font-light italic leading-snug text-stone-100 sm:text-[1.6rem]">
            <span aria-hidden="true" className="absolute -left-3 -top-3 font-display text-5xl not-italic leading-none text-violet-400/30">“</span>
            {data.quote}
          </blockquote>
          <figcaption className="mt-4 flex items-center gap-3 text-xs uppercase tracking-[0.28em] text-stone-400">
            <span aria-hidden="true" className="h-px w-8 bg-gradient-to-r from-accent-300/70 to-transparent" />
            <span data-testid="daily-quote-author">{data.author}</span>
          </figcaption>
        </motion.div>
      ) : (
        <div aria-hidden="true" className="mt-4 space-y-2.5">
          <div className="h-5 w-11/12 animate-pulse rounded bg-white/[0.06]" />
          <div className="h-5 w-8/12 animate-pulse rounded bg-white/[0.05]" />
          <div className="mt-4 h-3 w-24 animate-pulse rounded bg-white/[0.04]" />
        </div>
      )}
    </figure>
  );
}
