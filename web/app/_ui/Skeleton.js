// Skeleton - khung cho noi dung dang tai (an voi trinh doc man hinh; LoadingRegion bao "Dang tai…").
// Thuan CSS -> dung duoc trong loading.js (server) va trong client.

export function Skeleton({ className = "h-4 w-full", rounded = "" }) {
  return <span aria-hidden="true" className={`ui-skel block ${rounded} ${className}`} />;
}

export function SkeletonText({ lines = 3, className = "" }) {
  return (
    <span aria-hidden="true" className={`block space-y-2 ${className}`}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={`h-3.5 ${i === lines - 1 ? "w-3/5" : "w-full"}`} />
      ))}
    </span>
  );
}

export function SkeletonCard({ className = "", media = false }) {
  return (
    <span aria-hidden="true" className={`block rounded-panel border border-[var(--hairline)] p-4 ${className}`}>
      {media && <Skeleton className="mb-3 aspect-video w-full" rounded="rounded-xl" />}
      <span className="mb-3 flex items-center gap-3">
        <Skeleton className="size-9 shrink-0" rounded="rounded-xl" />
        <Skeleton className="h-4 w-2/5" />
      </span>
      <SkeletonText lines={2} />
    </span>
  );
}

/** Vung dang tai co thong bao cho trinh doc man hinh. */
export function LoadingRegion({ label = "Đang tải…", className = "", children }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
