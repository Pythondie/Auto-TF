// Trang thai chung cho moi module: dang tai (AppSkeleton), trong (EmptyState), loi (ErrorState).
// Giong van dark-fantasy cua Tro Tan; thuan CSS -> dung duoc o server lan client.
import { CloudOff, Feather, RotateCw } from "lucide-react";
import Button from "./Button";
import { LoadingRegion, Skeleton, SkeletonText } from "./Skeleton";

/** Trong: bieu tuong + loi dan + 1 hanh dong chinh (CTA). */
export function EmptyState({ icon: Icon = Feather, title, description, action, secondary, compact = false, className = "", testId = "empty-state" }) {
  return (
    <div data-testid={testId} className={`flex flex-col items-center justify-center text-center ${compact ? "gap-2 px-4 py-6" : "gap-3 px-6 py-12"} ${className}`}>
      <span aria-hidden="true" className={`relative grid place-items-center rounded-full border border-[var(--glass-border)] bg-white/[0.03] ${compact ? "size-11" : "size-14"}`}>
        <span className="absolute inset-0 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--glow-color)_22%,transparent),transparent_70%)]" />
        <Icon className={`relative text-accent-300/90 ${compact ? "size-5" : "size-6"}`} strokeWidth={1.5} />
      </span>
      <p className={`font-display leading-snug text-stone-100 ${compact ? "text-lg" : "text-xl"}`}>{title}</p>
      {description && <p className="max-w-sm text-sm leading-relaxed text-stone-400">{description}</p>}
      {(action || secondary) && <div className="mt-1 flex flex-wrap items-center justify-center gap-2">{action}{secondary}</div>}
    </div>
  );
}

/** Loi: thong diep than thien (khong do loi ky thuat len dau), chi tiet nho ben duoi, nut Thu lai. */
export function ErrorState({
  title = "Ngọn nến vừa tắt giữa chừng",
  description = "Có lỗi khi tải nội dung này. Kiểm tra mạng rồi thử lại nhé.",
  error, onRetry, retryLabel = "Thử lại", busy = false, compact = false, className = "", testId = "error-state",
}) {
  const detail = typeof error === "string" ? error : error?.message;
  return (
    <div role="alert" data-testid={testId} className={`flex flex-col items-center justify-center text-center ${compact ? "gap-2 px-4 py-6" : "gap-3 px-6 py-12"} ${className}`}>
      <span aria-hidden="true" className={`grid place-items-center rounded-full border border-blood-500/40 bg-blood-500/10 ${compact ? "size-11" : "size-14"}`}>
        <CloudOff className={`text-red-300 ${compact ? "size-5" : "size-6"}`} strokeWidth={1.5} />
      </span>
      <p className={`font-display leading-snug text-stone-100 ${compact ? "text-lg" : "text-xl"}`}>{title}</p>
      {description && <p className="max-w-sm text-sm leading-relaxed text-stone-400">{description}</p>}
      {detail && <p className="max-w-sm break-words font-mono text-xs text-stone-500">{detail}</p>}
      {onRetry && (
        <Button variant="secondary" size={compact ? "sm" : "md"} icon={RotateCw} busy={busy} onClick={onRetry} className="mt-1">{retryLabel}</Button>
      )}
    </div>
  );
}

/** Khung ung dung dang mo (lazy chunk): thanh tieu de + vai the, giu bo cuc on dinh. */
export function AppSkeleton({ label = "Đang mở ứng dụng…" }) {
  return (
    <LoadingRegion label={label} className="flex h-full flex-col gap-4 p-4" >
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 shrink-0" rounded="rounded-2xl" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3 w-64 max-w-full" />
        </div>
      </div>
      <Skeleton className="h-24 w-full" rounded="rounded-panel" />
      <div className="grid flex-1 gap-3 sm:grid-cols-2">
        <span className="block rounded-panel border border-[var(--hairline)] p-4"><SkeletonText lines={3} /></span>
        <span className="block rounded-panel border border-[var(--hairline)] p-4"><SkeletonText lines={3} /></span>
      </div>
    </LoadingRegion>
  );
}
