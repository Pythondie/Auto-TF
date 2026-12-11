// Gia vang + ty gia cho trang cong cu render tu server (/gia-vang, /ty-gia), qua tang du lieu v5 (lib/data):
// Data Cache chung moi instance (TTL lib/data/ttl.ts) + cho toi da SSR_WAIT_MS; cham -> ban last-good (banner gio cu)
// va giu function song de lay xong. Khong co gi -> null (cong cu tu tai qua /api/market phia client). Chi server.
import "server-only";
import { peekData } from "@/lib/data/cache";
import { toLegacyMarket } from "@/lib/data/legacy-market";

/** Shape cu cua /api/market (xem lib/data/legacy-market.ts) hoac null. */
export async function peekMarket(waitMs) {
  const [gold, fx] = await Promise.all([peekData("gold", waitMs), peekData("fx", waitMs)]);
  return toLegacyMarket(gold, fx);
}
