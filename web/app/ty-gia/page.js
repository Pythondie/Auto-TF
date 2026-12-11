// /ty-gia - trang cong cu SEO (Phase 2): cong cu = DUNG khoi Ty gia cua cua so Tien ich (FxTool), du lieu render san
// tu server (chung bo nho dem voi /gia-vang).
import { FxTool } from "../_apps/TienIch";
import ToolPage from "../_components/tools/ToolPage";
import ProgLinks from "../_components/prog/ProgLinks";
import { peekMarket } from "@/lib/tools/market-cache";
import { toolMeta } from "@/lib/tools/meta";

export const metadata = toolMeta("ty-gia");
export const dynamic = "force-dynamic";

export default async function TyGiaPage() {
  const d = await peekMarket();
  return (
    <ToolPage slug="ty-gia" aside={<ProgLinks group="ty-gia" title="Tỷ giá từng ngoại tệ" />}>
      <FxTool initial={d} />
    </ToolPage>
  );
}
