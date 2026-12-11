// /gia-vang - trang cong cu SEO (Phase 2): noi dung tu lib/tools/registry, cong cu = DUNG khoi Gia vang cua cua so
// Tien ich (GoldTool). Bang gia render san tu server (Data Cache 10 phut, cho toi da 1,2 giay) -> co noi dung that
// ca khi chua chay JS; cham / loi -> cong cu tu tai qua /api/market.
import { GoldTool } from "../_apps/TienIch";
import ToolPage from "../_components/tools/ToolPage";
import ProgLinks from "../_components/prog/ProgLinks";
import { peekMarket } from "@/lib/tools/market-cache";
import { toolMeta } from "@/lib/tools/meta";

export const metadata = toolMeta("gia-vang");
// Gia doi lien tuc + JSON-LD can nonce CSP -> render theo request
export const dynamic = "force-dynamic";

export default async function GiaVangPage() {
  const d = await peekMarket();
  return (
    <ToolPage slug="gia-vang" aside={<ProgLinks group="gia-vang" title="Giá từng loại vàng" />}>
      <GoldTool initial={d} />
    </ToolPage>
  );
}
