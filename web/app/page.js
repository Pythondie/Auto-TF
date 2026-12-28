import LazyRain from "./_components/LazyRain";
import Desktop from "./_desktop/Desktop";
import HomeScreen from "./_desktop/HomeScreen";
import { peekDailyQuote } from "@/lib/daily-quote";
import { peekAffiliateMeta } from "@/lib/affiliate";
import JsonLd from "./_components/JsonLd";
import { HOME_TITLE, OG_IMAGE, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/seo";
import { cookies } from "next/headers";
import { preload } from "react-dom";
import { THEME_COOKIE, themeMeta } from "@/lib/themes";
import { appMeta } from "@/lib/app-meta";
import { routeFor } from "@/lib/app-routes";
import { homeStory } from "@/lib/home-story";
import { kindLimit } from "@/lib/tarot-quota";

// openGraph cua trang THAY the (khong tron) openGraph cua layout -> khai bao day du
// Deep link /?app=<id>[&tab=] -> tieu de + mo ta rieng cua ung dung (het trung tieu de, xem truoc chia se dung);
// canonical: tien ich co duong dan rieng (/gia-vang, /tarot...) -> tro ve duong dan do (gom tin hieu SEO, khong trung
// noi dung); con lai "/" (cung mot trang Sanh). App la / khong co -> meta trang chu.
export async function generateMetadata({ searchParams }) {
  const sp = await searchParams;
  const app = appMeta(sp);
  const pretty = app ? routeFor(String(sp?.app || ""), typeof sp?.tab === "string" ? sp.tab : undefined) : "/";
  const canonical = pretty.startsWith("/?") ? "/" : pretty.split("?")[0];
  // "Mở <Tên>": khac trang huong dan cung ten (/que-sang "Quẻ sáng - ...") -> khong trung tieu de
  const title = app ? `Mở ${app.name} · ${SITE_NAME}` : HOME_TITLE;
  const description = app ? app.desc : SITE_DESCRIPTION;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical },
    openGraph: { type: "website", locale: "vi_VN", siteName: SITE_NAME, url: canonical, title, description, images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE.url] },
  };
}

// schema.org: WebSite (ten site) + WebApplication (ung dung web mien phi, tieng Viet)
const LD = [
  {
    "@context": "https://schema.org", "@type": "WebSite", name: SITE_NAME, url: SITE_URL, inLanguage: "vi", description: SITE_DESCRIPTION,
  },
  {
    "@context": "https://schema.org", "@type": "WebApplication", name: SITE_NAME, url: SITE_URL, inLanguage: "vi",
    applicationCategory: "UtilitiesApplication", operatingSystem: "Mọi trình duyệt hiện đại", browserRequirements: "Cần JavaScript",
    description: SITE_DESCRIPTION, image: `${SITE_URL}/icons/og-1200x630.jpg`,
    offers: { "@type": "Offer", price: "0", priceCurrency: "VND" },
    featureList: ["Tử vi, Tarot, Kinh Dịch", "Xem ngày tốt · lịch vạn sự", "Hợp tuổi đôi lứa", "Giải mộng AI", "Nhật ký + Quẻ sáng mỗi ngày", "AI viết caption, tóm tắt, dịch", "Ghi chú & việc cần làm + Pomodoro", "Giá vàng, tỷ giá, đổi đơn vị", "Rạp phim", "Trạm Game cổ điển", "Điện thoại Android trên mây", "Máy tính", "Kho dữ liệu", "Bảng lệnh Ctrl+K", "Dùng ngoại tuyến (PWA)"]
  },
];

// Trang chu = Desktop cua WebOS: mua roi, dong ho, Loi sam hom nay va icon ung dung. Bang GitHub Actions
// (deploy, CI, bao tri, Lighthouse...) nam trong ung dung "Automation Control" (icon / Dock / Ctrl K).
// Loi sam render san tu server neu co ngay (LCP khong phai cho JS + fetch), qua 250ms -> client tu tai.
// Luon render theo request: dong ho + loi sam phai dung thoi diem (layout cung doc cookie theme).
export const dynamic = "force-dynamic";

export default async function Home() {
  // Loi sam (LCP trang chu) viet bang chu NGHIENG cua font tieu de: tai som cung font thuong (header Link)
  const italic = themeMeta((await cookies()).get(THEME_COOKIE)?.value).italic;
  if (italic) preload(italic, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  // Song song: loi sam (<= 250ms) + co hien Goc Deal khong (<= 150ms, ghi nho 30 giay / instance)
  const [q, dealsMeta] = await Promise.all([peekDailyQuote(250), peekAffiliateMeta(150)]);
  const initialQuote = q?.quote ? { quote: q.quote, author: q.author, date: q.date, source: q.source } : null;
  // Mach ke chuyen "Một ngày" (Scrolltide): so lieu that hom nay, tinh thuan tu lich (khong mang). Loi -> van hien chu, bo hien vat.
  let story = null;
  try { story = homeStory({ writeFree: kindLimit("write") }); } catch { story = null; }
  return (
    <Desktop dealsMeta={dealsMeta}>
      <JsonLd data={LD} />
      <LazyRain />
      <HomeScreen initialQuote={initialQuote} dealsMeta={dealsMeta} story={story} />
    </Desktop>
  );
}
