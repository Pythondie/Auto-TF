import LazyRain from "./_components/LazyRain";
import Desktop from "./_desktop/Desktop";
import HomeScreen from "./_desktop/HomeScreen";
import { peekDailyQuote } from "@/lib/daily-quote";
import { peekAffiliateMeta } from "@/lib/affiliate";
import JsonLd from "./_components/JsonLd";
import { OG_IMAGE, SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, SITE_URL } from "@/lib/seo";

// openGraph cua trang THAY the (khong tron) openGraph cua layout -> khai bao day du
export const metadata = {
  alternates: { canonical: "/" },
  openGraph: { type: "website", locale: "vi_VN", siteName: SITE_NAME, url: "/", title: `${SITE_NAME} · ${SITE_TAGLINE}`, description: SITE_DESCRIPTION, images: [OG_IMAGE] },
};

// schema.org: WebSite (ten site + o tim kiem -> bang lenh) + WebApplication (ung dung web mien phi, tieng Viet)
const LD = [
  {
    "@context": "https://schema.org", "@type": "WebSite", name: SITE_NAME, url: SITE_URL, inLanguage: "vi", description: SITE_DESCRIPTION,
    potentialAction: { "@type": "SearchAction", target: `${SITE_URL}/?app=browser&q={search_term_string}`, "query-input": "required name=search_term_string" },
  },
  {
    "@context": "https://schema.org", "@type": "WebApplication", name: SITE_NAME, url: SITE_URL, inLanguage: "vi",
    applicationCategory: "UtilitiesApplication", operatingSystem: "Mọi trình duyệt hiện đại", browserRequirements: "Cần JavaScript",
    description: SITE_DESCRIPTION, image: `${SITE_URL}/icons/og-1200x630.jpg`,
    offers: { "@type": "Offer", price: "0", priceCurrency: "VND" },
    featureList: ["Lời sấm mỗi ngày", "Rạp phim", "Trình duyệt chế độ đọc", "Short Feed", "Kho dữ liệu", "Trạm Game cổ điển", "4 giao diện", "Bảng lệnh Ctrl+K", "Dùng ngoại tuyến (PWA)"],
  },
];

// Trang chu = Desktop cua WebOS: mua roi, dong ho, Loi sam hom nay va icon ung dung. Bang GitHub Actions
// (Microsoft Rewards, Shopee, OSINT Bot) nam trong ung dung "Automation Control" (icon / Dock / Ctrl K).
// Loi sam render san tu server neu co ngay (LCP khong phai cho JS + fetch), qua 250ms -> client tu tai.
// Luon render theo request: dong ho + loi sam phai dung thoi diem (layout cung doc cookie theme).
export const dynamic = "force-dynamic";

export default async function Home() {
  // Song song: loi sam (<= 250ms) + co hien Goc Deal khong (<= 150ms, ghi nho 30 giay / instance)
  const [q, dealsMeta] = await Promise.all([peekDailyQuote(250), peekAffiliateMeta(150)]);
  const initialQuote = q?.quote ? { quote: q.quote, author: q.author, date: q.date, source: q.source } : null;
  return (
    <Desktop dealsMeta={dealsMeta}>
      <JsonLd data={LD} />
      <LazyRain />
      <HomeScreen initialQuote={initialQuote} dealsMeta={dealsMeta} />
    </Desktop>
  );
}
