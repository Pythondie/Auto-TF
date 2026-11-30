// Khung trang con khi dang tai (loading.js): giu dung bo cuc that (nut Sanh, tieu de, luoi the)
// -> chuyen trang khong nhay layout (CLS ~ 0). Thuan CSS, server component.
import { LoadingRegion, Skeleton, SkeletonCard } from "./Skeleton";

export default function RouteSkeleton({ label = "Đang tải trang…", cards = 6, media = false, columns = "sm:grid-cols-2 lg:grid-cols-3" }) {
  return (
    <main id="noi-dung" tabIndex={-1} className="outline-none relative mx-auto w-full max-w-7xl px-4 pb-24 pt-6 sm:px-8 sm:pt-10">
      <LoadingRegion label={label}>
        <Skeleton className="mb-8 h-9 w-24" rounded="rounded-control" />
        <Skeleton className="h-3 w-48" />
        <Skeleton className="mt-4 h-12 w-72 max-w-full sm:h-14" />
        <Skeleton className="mt-6 h-px w-64" />
        <div className={`mt-10 grid gap-4 ${columns}`}>
          {Array.from({ length: cards }, (_, i) => <SkeletonCard key={i} media={media} />)}
        </div>
      </LoadingRegion>
    </main>
  );
}
