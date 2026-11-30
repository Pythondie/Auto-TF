import LazyRain from "./_components/LazyRain";
import Desktop from "./_desktop/Desktop";
import HomeScreen from "./_desktop/HomeScreen";
import { peekDailyQuote } from "@/lib/daily-quote";

// Trang chu = Desktop cua WebOS: mua roi, dong ho, Loi sam hom nay va icon ung dung. Bang GitHub Actions
// (Microsoft Rewards, Shopee, OSINT Bot) nam trong ung dung "Automation Control" (icon / Dock / Ctrl K).
// Loi sam render san tu server neu co ngay (LCP khong phai cho JS + fetch), qua 250ms -> client tu tai.
// Luon render theo request: dong ho + loi sam phai dung thoi diem (layout cung doc cookie theme).
export const dynamic = "force-dynamic";

export default async function Home() {
  const q = await peekDailyQuote(250);
  const initialQuote = q?.quote ? { quote: q.quote, author: q.author, date: q.date, source: q.source } : null;
  return (
    <Desktop>
      <LazyRain />
      <HomeScreen initialQuote={initialQuote} />
    </Desktop>
  );
}
