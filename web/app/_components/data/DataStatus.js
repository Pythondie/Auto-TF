// Trang thai du lieu dung chung (spec v5 0.4 + 1.5) cho moi khoi hien so lieu (cua so Tien ich, /gia-vang, /ty-gia,
// trang programmatic Phase 3):
//   <SourceLine>  "Cập nhật lần cuối: 21:11, 09/12/2026 · Nguồn: PNJ, gold-api.com" (bat buoc tren moi trang co so lieu)
//   <StaleBanner> "Dữ liệu lúc HH:mm dd/MM (nguồn đang cập nhật lại)" - 1 dong duoi bang khi dang dung ban du phong
//   <Maintenance> "Nguồn đang bảo trì, vui lòng thử lại sau" + ve trang chu - KHONG BAO GIO render bang rong / 0 / NaN.
// Gio co dinh mui gio Viet Nam (lib/data/format) -> HTML may chu va client giong het, khong lech hydrate.
import Link from "next/link";
import { CloudOff, Home, RefreshCw } from "lucide-react";
import { staleText, updatedAt } from "@/lib/data/format";
import Button from "../../_ui/Button";
import { EmptyState } from "../../_ui/States";

/**
 * "Cập nhật lần cuối: 21:11, 09/12/2026 · Nguồn: PNJ, gold-api.com". Khong ro nguon -> cau mien tru thay cho ten nguon
 * (khong bao gio tu dat ten nguon). Gio co dinh mui gio Viet Nam -> HTML server = client (khong lech hydrate).
 */
export function SourceLine({ sources = [], at }) {
  const when = at ? updatedAt(at) : "";
  if (!sources.length && !when) return null;
  return (
    <p className="text-xs leading-relaxed text-stone-400" data-testid="source-line">
      {when && <>Cập nhật lần cuối: <span className="tabular-nums text-stone-300">{when}</span></>}
      {when && " · "}
      {sources.length > 0 ? <>Nguồn: {sources.join(", ")}</> : <>Số liệu chỉ mang tính tham khảo, có thể khác giá giao dịch thực tế.</>}
    </p>
  );
}

export function StaleBanner({ at }) {
  return (
    <p role="status" data-testid="stale-banner" className="rounded-lg border border-amber-400/25 bg-amber-400/[0.06] px-3 py-1.5 text-xs text-amber-200">
      {staleText(at)}
    </p>
  );
}

/** Khong co du lieu nao (ke ca ban du phong). homeLink: trang cong cu rieng (o cua so desktop thi da o trang chu). */
export function Maintenance({ onRetry, busy = false, homeLink = false }) {
  return (
    <EmptyState
      compact
      testId="data-maintenance"
      icon={CloudOff}
      title="Nguồn đang bảo trì, vui lòng thử lại sau"
      action={onRetry && <Button size="sm" variant="secondary" icon={RefreshCw} busy={busy} onClick={onRetry}>Thử lại</Button>}
      secondary={homeLink && <Button as={Link} href="/" size="sm" variant="ghost" icon={Home}>Về trang chủ</Button>}
    />
  );
}
