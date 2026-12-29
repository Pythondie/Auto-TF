"use client";

// Goc Deal / Goi y: the san pham chon loc do admin dan (Turso) - Dark Gothic + Liquid Glass.
//  - Ung dung cua so binh thuong (man hinh chinh / Muc luc), KHONG popup, khong tu mo.
//  - Zero-Bandwidth: ban sao trong localStorage (10 phut) + ETag/304; anh tai luoi, khong Referer.
//  - Minh bach: nhan "Liên kết tiếp thị" tren moi the + dong giai thich; link mo tab moi rel="noopener noreferrer sponsored".
//  - Thanh vien da duyet: admin bat "uu tien thanh vien" -> danh sach gon (compact) hoac an han (hidden, van co nut "Vẫn xem").
import { useCallback, useEffect, useMemo, useState } from "react";
import { BadgePercent, ExternalLink, Gem, Info, RefreshCw, Sparkles, WifiOff } from "lucide-react";
import { CATEGORIES, FINANCE_CATEGORY, categoryLabel, safeHref } from "@/lib/affiliate-rules";
import { loadDeals, readCachedDeals } from "../_lib/deals";
import { usePlan } from "../_lib/plan";
import DealImage from "../_components/DealImage";
import Button from "../_ui/Button";
import { EmptyState, ErrorState } from "../_ui/States";
import { Skeleton } from "../_ui/Skeleton";


function SponsoredTag({ className = "" }) {
  return (
    <span className={`inline-flex items-center gap-1 lg-chip rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.14em] text-stone-200 ${className}`}>
      <BadgePercent className="size-3" aria-hidden="true" />
      Liên kết tiếp thị
    </span>
  );
}

function DealCard({ deal }) {
  const href = safeHref(deal.affiliate_url);
  return (
    <li className="group/deal lg lg-flat lg-i flex min-w-0 flex-col overflow-hidden rounded-[var(--glass-radius-lg)]" data-testid="deal-card">
      <span aria-hidden="true" className="gold-hairline" />
      <div className="relative aspect-[4/3] overflow-hidden bg-black/30">
        <DealImage src={deal.image_url} alt={deal.title} className="size-full transition-transform duration-500 motion-safe:group-hover/deal:scale-[1.03]" iconClass="size-10" testId="deal-image" />
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent" />
        <SponsoredTag className="absolute left-2 top-2" />
        <span className="absolute bottom-2 left-2 lg-chip rounded-full px-2 py-0.5 text-[11px] text-stone-200">{categoryLabel(deal.category)}</span>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3.5">
        <h3 className="line-clamp-2 font-display text-[17px] leading-snug text-stone-100" data-testid="deal-title">{deal.title}</h3>
        {deal.description && <p className="line-clamp-2 text-xs leading-relaxed text-stone-400">{deal.description}</p>}
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          {deal.price_label ? <span className="text-gold font-semibold tabular-nums" data-testid="deal-price">{deal.price_label}</span> : <span />}
          {href ? (
            <a href={href} target="_blank" rel="noopener noreferrer sponsored" data-testid="deal-link"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-control border border-accent-300/40 bg-accent-400/90 px-3 text-sm font-semibold text-black shadow-soft outline-offset-2 transition-colors hover:bg-accent-300">
              Xem deal <ExternalLink className="size-3.5" aria-hidden="true" />
              <span className="sr-only"> (mở tab mới, liên kết tiếp thị Shopee)</span>
            </a>
          ) : <span className="text-xs text-stone-500">Link không hợp lệ</span>}
        </div>
      </div>
    </li>
  );
}

function DealRow({ deal }) {
  const href = safeHref(deal.affiliate_url);
  return (
    <li data-testid="deal-row">
      <a href={href || undefined} target="_blank" rel="noopener noreferrer sponsored" aria-disabled={!href || undefined}
        className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] p-2 outline-offset-2 transition-colors hover:border-white/15 hover:bg-white/[0.06]">
        <DealImage src={deal.image_url} alt="" className="size-11 shrink-0 rounded-lg" iconClass="size-4" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-stone-100">{deal.title}</span>
          <span className="block truncate text-[11px] text-stone-500">{categoryLabel(deal.category)} · Liên kết tiếp thị</span>
        </span>
        {deal.price_label && <span className="text-gold shrink-0 text-sm font-semibold tabular-nums">{deal.price_label}</span>}
        <ExternalLink className="size-3.5 shrink-0 text-stone-500" aria-hidden="true" />
        <span className="sr-only"> (mở tab mới)</span>
      </a>
    </li>
  );
}

export default function Deals() {
  const plan = usePlan();
  const [state, setState] = useState(() => ({ data: null, at: 0, loading: true, error: null }));
  const [cat, setCat] = useState("all");
  const [showAnyway, setShowAnyway] = useState(false);

  const load = useCallback(async (force = false) => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const r = await loadDeals({ force });
      setState({ data: r.data, at: r.at, loading: false, error: null });
    } catch (err) {
      const cached = err.cached || readCachedDeals();
      setState({ data: cached?.data || null, at: cached?.at || 0, loading: false, error: err });
    }
  }, []);

  useEffect(() => {
    // Hien ngay ban sao (neu co) roi moi kiem tra mang
    const cached = readCachedDeals();
    if (cached) setState({ data: cached.data, at: cached.at, loading: true, error: null });
    load(false);
  }, [load]);

  // Uu dai tai chinh hien tren trang giá vàng / tỷ giá / lãi suất, khong lan vao Goc Deal (Shopee)
  const deals = useMemo(() => (state.data?.deals || []).filter((d) => d.category !== FINANCE_CATEGORY), [state.data]);
  const cats = useMemo(() => CATEGORIES.filter((c) => deals.some((d) => d.category === c.id)), [deals]);
  const shown = cat === "all" ? deals : deals.filter((d) => d.category === cat);
  const vipMode = plan.approved ? state.data?.vipMode || "normal" : "normal";
  const compact = vipMode === "compact";

  let body;
  if (!state.data && state.loading) {
    body = (
      <ul aria-hidden="true" className="grid grid-cols-1 gap-3 @md:grid-cols-2 @3xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <li key={i} className="rounded-panel border border-[var(--hairline)] p-3">
            <Skeleton className="aspect-[4/3] w-full" rounded="rounded-xl" />
            <Skeleton className="mt-3 h-4 w-4/5" />
            <Skeleton className="mt-2 h-3 w-3/5" />
          </li>
        ))}
      </ul>
    );
  } else if (!state.data) {
    body = <ErrorState title="Góc Deal chưa mở được" description="Không tải được danh sách gợi ý. Kiểm tra mạng rồi thử lại." error={state.error} onRetry={() => load(true)} busy={state.loading} testId="deals-error" />;
  } else if (!state.data.enabled) {
    body = <EmptyState icon={Gem} title="Góc Deal đang tạm nghỉ" description="Admin đã tạm ẩn mục gợi ý. Quay lại sau nhé." testId="deals-disabled" />;
  } else if (vipMode === "hidden" && !showAnyway) {
    body = (
      <EmptyState icon={Sparkles} title="Đã ẩn gợi ý cho thành viên" testId="deals-vip-hidden"
        description="Thành viên đã duyệt được ưu tiên không thấy mục tiếp thị. Bạn vẫn có thể xem nếu muốn."
        action={<Button size="sm" onClick={() => setShowAnyway(true)}>Vẫn xem</Button>} />
    );
  } else if (deals.length === 0) {
    body = <EmptyState icon={Gem} title="Chưa có gợi ý nào" description="Admin chưa đăng deal nào – ghé lại sau ít hôm." testId="deals-empty" />;
  } else {
    body = compact ? (
      <ul className="grid grid-cols-1 gap-2 @2xl:grid-cols-2" data-testid="deals-list" data-mode="compact">
        {shown.map((d) => <DealRow key={d.id} deal={d} />)}
      </ul>
    ) : (
      <ul className="grid grid-cols-1 gap-3 @md:grid-cols-2 @3xl:grid-cols-3" data-testid="deals-list" data-mode="cards">
        {shown.map((d) => <DealCard key={d.id} deal={d} />)}
      </ul>
    );
  }

  const listing = state.data?.enabled && deals.length > 0 && !(vipMode === "hidden" && !showAnyway);

  return (
    <div className="@container flex h-full min-h-0 flex-col overflow-y-auto overscroll-contain p-4 sm:p-5" data-testid="deals-app">
      <header className="mb-3 flex flex-wrap items-center gap-3">
        <span className="lg grid size-10 shrink-0 place-items-center rounded-2xl">
          <Gem className="size-5 text-amber-300 drop-shadow-[0_0_10px_currentColor]" strokeWidth={1.5} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl leading-tight text-stone-100">Góc Deal</h2>
          <p className="text-xs text-stone-500">Gợi ý chọn lọc · cập nhật bởi admin{compact ? " · chế độ gọn cho thành viên" : ""}</p>
        </div>
        <Button size="sm" variant="ghost" icon={RefreshCw} busy={state.loading && Boolean(state.data)} onClick={() => load(true)} aria-label="Làm mới Góc Deal">Làm mới</Button>
      </header>

      {listing && (
        <p className="mb-3 flex items-start gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-[11px] leading-relaxed text-stone-400" data-testid="deals-disclosure">
          <Info className="mt-px size-3.5 shrink-0 text-accent-300/80" aria-hidden="true" />
          <span className="min-w-0">Các link là <b className="font-medium text-stone-300">liên kết tiếp thị</b> (Shopee Affiliate): Website của Trọng Đại có thể nhận hoa hồng nhỏ, giá bạn trả không đổi. Link mở ở tab mới.</span>
        </p>
      )}

      {state.error && state.data && (
        <p role="status" className="mb-3 flex items-center gap-2 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-3 py-2 text-xs text-amber-100" data-testid="deals-stale">
          <WifiOff className="size-3.5 shrink-0" aria-hidden="true" />
          Đang hiện bản đã lưu lúc {new Date(state.at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })} – {state.error.message}
        </p>
      )}

      {listing && cats.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Lọc theo danh mục" data-testid="deals-filter">
          {[{ id: "all", label: `Tất cả (${deals.length})` }, ...cats].map((c) => (
            <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}
              className={`h-8 rounded-full border px-3 text-xs outline-offset-2 transition-colors ${cat === c.id ? "border-accent-300/50 bg-accent-400/15 text-accent-100" : "border-white/10 bg-white/[0.03] text-stone-400 hover:border-white/20 hover:text-stone-200"}`}>
              {c.label}
            </button>
          ))}
        </div>
      )}

      {body}
    </div>
  );
}
