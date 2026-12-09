// Trang thai du lieu dung chung (spec v5 0.4 + 1.5) cho moi khoi hien so lieu (cua so Tien ich, /gia-vang, /ty-gia,
// trang programmatic Phase 3):
//   <SourceLine>  "Nguồn: PNJ, gold-api.com · cập nhật 21:11 09/12/2026" (bat buoc tren moi trang co so lieu)
//   <StaleBanner> "Dữ liệu lúc HH:mm dd/MM (nguồn đang cập nhật lại)" - 1 dong duoi bang khi dang dung ban du phong
//   <Maintenance> "Nguồn đang bảo trì, vui lòng thử lại sau" + ve trang chu - KHONG BAO GIO render bang rong / 0 / NaN.
// Gio co dinh mui gio Viet Nam (lib/data/format) -> HTML may chu va client giong het, khong lech hydrate.
import Link from "next/link";
import { CloudOff, Home, RefreshCw } from "lucide-react";
import { hhmmDate, staleText } from "@/lib/data/format";
import Button from "../../_ui/Button";
import { EmptyState } from "../../_ui/States";

export function SourceLine({ sources = [], at }) {
  const when = at ? hhmmDate(at) : "";
  if (!sources.length && !when) return null;
  return (
    <p className="text-[11px] leading-relaxed text-stone-500">
      {sources.length > 0 && <>Nguồn: {sources.join(", ")}</>}
      {sources.length > 0 && when && " · "}
      {when && <>cập nhật {when}</>}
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
