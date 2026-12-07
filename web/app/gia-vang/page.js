// /gia-vang - trang SEO rieng cho cong cu Gia vang (cua so Tien ich tren Sanh): bang gia vang SJC / PNJ, vang the gioi
// va ty gia render san tu server -> co noi dung that cho cong cu tim kiem, nut mo thang cong cu.
// Du lieu: Vercel Data Cache 10 phut (chung moi instance) + cho toi da 1,2 giay; cham / loi -> van tra trang + nut mo cong cu.
import { unstable_cache } from "next/cache";
import { after } from "next/server";
import { Coins, Landmark, Ruler } from "lucide-react";
import { CinemaShell } from "../cinema/_ui/ui";
import JsonLd from "../_components/JsonLd";
import { buttonClass } from "../_ui/Button";
import { pageMeta, SITE_NAME, SITE_URL } from "@/lib/seo";
import { fetchMarket } from "@/lib/market";
import { mainGold, marketUsable, million, toolPageLd, vnd } from "@/lib/tool-pages";

const PATH = "/gia-vang";
const APP = "/?app=tienich&tab=vang";
const DESCRIPTION = "Giá vàng hôm nay: bảng giá vàng miếng SJC, nhẫn trơn và vàng nữ trang PNJ (mua vào – bán ra, đồng/lượng), giá vàng thế giới quy đổi và tỷ giá ngoại tệ – miễn phí, không cần cài đặt.";
const FX_SHOW = ["USD", "EUR", "JPY", "CNY", "KRW", "GBP", "AUD", "SGD", "THB"];

export const metadata = pageMeta({ title: "Giá vàng hôm nay · SJC, PNJ, thế giới", description: DESCRIPTION, path: PATH });
export const dynamic = "force-dynamic";

const cachedMarket = unstable_cache(
  async () => {
    const d = await fetchMarket({ timeoutMs: 5000 });
    if (!marketUsable(d)) throw new Error("chua lay duoc gia"); // loi -> khong luu cache
    return d;
  },
  ["gia-vang-market-v1"],
  { revalidate: 600, tags: ["market"] },
);

async function peekMarket(waitMs = 1200) {
  let timer;
  const work = cachedMarket();
  try {
    const hit = await Promise.race([work, new Promise((r) => { timer = setTimeout(() => r(null), waitMs); })]);
    if (!hit) after(() => work.catch(() => {})); // giu function song toi khi lay xong -> luot sau co san
    return hit;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const TOOLS = [
  { href: APP, label: "Mở bảng giá vàng", icon: Coins, primary: true, testId: "giavang-open" },
  { href: "/?app=tienich&tab=tygia", label: "Tỷ giá", icon: Landmark },
  { href: "/?app=tienich&tab=donvi", label: "Đổi đơn vị", icon: Ruler },
];

export default async function GiaVangPage() {
  const d = await peekMarket();
  const gold = d?.gold || [];
  const main = mainGold(gold);
  const fx = FX_SHOW.filter((c) => Number.isFinite(d?.fx?.vnd?.[c]));
  return (
    <CinemaShell kicker={`${SITE_NAME} · Giá vàng`} title="Giá vàng hôm nay">
      <JsonLd data={toolPageLd({ siteUrl: SITE_URL, siteName: SITE_NAME, path: PATH, name: "Giá vàng", description: DESCRIPTION, appPath: APP, category: "FinanceApplication", features: ["Giá vàng SJC, PNJ", "Giá vàng thế giới quy đổi", "Tỷ giá ngoại tệ", "Máy tính giá vàng", "Đổi đơn vị"] })} />

      <div className="max-w-3xl">
        <p className="text-lg leading-relaxed text-stone-300">{DESCRIPTION}</p>
        <ul className="mt-6 flex flex-wrap gap-3">
          {TOOLS.map(({ href, label, icon: Icon, primary, testId }) => (
            <li key={href}>
              { }
              <a href={href} data-testid={testId} className={buttonClass({ variant: primary ? "primary" : "secondary" })}>
                <Icon className="size-4" aria-hidden="true" /> {label}
              </a>
            </li>
          ))}
        </ul>
      </div>

      {(main || d?.world) && (
        <section className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-2" aria-label="Giá nổi bật">
          {main && (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <h2 className="text-sm text-stone-300">{main.name}</h2>
              <div className="mt-2 flex items-end justify-between gap-2">
                <p><span className="block text-xs text-stone-500">Mua vào</span><span className="font-display text-2xl tabular-nums text-white">{million(main.buy)}</span></p>
                <p className="text-right"><span className="block text-xs text-stone-500">Bán ra</span><span className="font-display text-2xl tabular-nums text-white">{million(main.sell)}</span></p>
              </div>
            </div>
          )}
          {d?.world && (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <h2 className="text-sm text-stone-300">Vàng thế giới</h2>
              <div className="mt-2 flex items-end justify-between gap-2">
                <p><span className="block text-xs text-stone-500">USD/oz</span><span className="font-display text-2xl tabular-nums text-white">{d.world.usdPerOz.toLocaleString("en-US", { maximumFractionDigits: 1 })}</span></p>
                {d.world.vndPerLuong && <p className="text-right"><span className="block text-xs text-stone-500">Quy đổi/lượng</span><span className="font-display text-2xl tabular-nums text-white">{million(d.world.vndPerLuong)}</span></p>}
              </div>
            </div>
          )}
        </section>
      )}

      {gold.length > 0 && (
        <section className="mt-10" aria-labelledby="bang-h">
          <h2 id="bang-h" className="font-display text-2xl text-stone-100">Bảng giá vàng (đồng/lượng)</h2>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-2">
            <table className="w-full text-sm" data-testid="giavang-table">
              <thead><tr className="text-left text-xs uppercase tracking-wider text-stone-500"><th className="py-2 font-normal">Loại</th><th className="py-2 pl-3 text-right font-normal">Mua</th><th className="py-2 pl-3 text-right font-normal">Bán</th></tr></thead>
              <tbody className="divide-y divide-white/[0.05]">
                {gold.map((g) => (
                  <tr key={g.id}>
                    <td className="py-2 pr-2 text-stone-200">{g.name}</td>
                    <td className="whitespace-nowrap py-2 pl-3 text-right tabular-nums text-stone-300">{vnd(g.buy)}</td>
                    <td className="whitespace-nowrap py-2 pl-3 text-right tabular-nums text-white">{vnd(g.sell)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {fx.length > 0 && (
        <section className="mt-10" aria-labelledby="fx-h">
          <h2 id="fx-h" className="font-display text-2xl text-stone-100">Tỷ giá ngoại tệ (VND)</h2>
          <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" data-testid="giavang-fx">
            {fx.map((c) => (
              <li key={c} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-sm">
                <span className="font-mono text-stone-400">{c}</span>
                <span className="tabular-nums text-stone-100">{d.fx.vnd[c] >= 100 ? vnd(d.fx.vnd[c]) : d.fx.vnd[c].toLocaleString("vi-VN", { maximumFractionDigits: 2 })}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!marketUsable(d) && (
        <section className="mt-10 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-stone-300" data-testid="giavang-pending">
          Đang cập nhật giá – mở bảng giá vàng để xem trực tiếp.
        </section>
      )}
    </CinemaShell>
  );
}
