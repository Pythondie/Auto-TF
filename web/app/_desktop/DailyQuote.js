"use client";

// Loi sam hom nay (Daily Quote) cho trang chu: quote cua hom nay tu /api/daily-quote (AI phia server + cache Turso).
//  - Luu ban sao theo ngay trong localStorage -> mo lai trang trong ngay hien ngay, khong goi API.
//  - Server render san quote (initialQuote) neu co ngay -> hien o lan ve dau tien, khong cho JS.
//  - Giao dien: HomeScreen (Quote) - chu lon sang dan theo cuon.
import { useEffect, useState } from "react";
import { api } from "../_lib/api";
import { readStore, writeStore } from "../_lib/storage";

const KEY = "desktop.dailyQuote";
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const OFFLINE = { quote: "Đêm nay mưa vẫn rơi, và ta vẫn thắp nến chờ những điều chưa kể.", author: "Trọng Đại" };

/** Loi sam hom nay: ban server (neu co) -> ban luu trong ngay -> goi API -> cau du phong ngoai tuyen. */
export function useDailyQuote(initialQuote = null) {
  const [data, setData] = useState(initialQuote);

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
  return data;
}
