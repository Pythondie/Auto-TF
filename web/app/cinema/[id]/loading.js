import { LoadingRegion, Skeleton, SkeletonText } from "../../_ui/Skeleton";

export default function Loading() {
  return (
    <main id="noi-dung" tabIndex={-1} className="outline-none relative mx-auto w-full max-w-7xl px-4 pb-24 pt-6 sm:px-8 sm:pt-10">
      <LoadingRegion label="Đang tải phim…">
        <Skeleton className="mb-8 h-9 w-24" rounded="rounded-control" />
        <Skeleton className="aspect-video w-full" rounded="rounded-panel" />
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_20rem]">
          <div>
            <Skeleton className="h-10 w-2/3" />
            <SkeletonText lines={4} className="mt-4" />
          </div>
          <Skeleton className="h-48 w-full" rounded="rounded-panel" />
        </div>
      </LoadingRegion>
    </main>
  );
}
