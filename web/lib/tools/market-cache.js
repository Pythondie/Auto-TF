// Gia vang + ty gia cho trang cong cu render tu server (/gia-vang, /ty-gia): Vercel Data Cache 10 phut (chung moi
// instance, chung giua 2 trang) + cho toi da 1,2 giay. Cham / loi -> tra null, trang van render (cong cu tu tai qua
// /api/market phia client). Chi server.
import "server-only";
import { unstable_cache } from "next/cache";
import { after } from "next/server";
import { fetchMarket } from "@/lib/market";
import { marketUsable } from "@/lib/tool-pages";

const cachedMarket = unstable_cache(
  async () => {
    const d = await fetchMarket({ timeoutMs: 5000 });
    if (!marketUsable(d)) throw new Error("chua lay duoc gia"); // loi -> khong luu cache
    return d;
  },
  ["gia-vang-market-v1"],
  { revalidate: 600, tags: ["market"] },
);

export async function peekMarket(waitMs = 1200) {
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
