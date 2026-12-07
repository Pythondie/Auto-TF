import { LoadingRegion, Skeleton, SkeletonText } from "../../_ui/Skeleton";

export default function Loading() {
  return (
    <main id="noi-dung" tabIndex={-1} className="outline-none relative mx-auto w-full max-w-7xl px-4 pb-24 pt-6 sm:px-8 sm:pt-10">
      <LoadingRegion label="Đang tải phim…">
        <Skeleton className="mb-8 h-11 w-24" rounded="rounded-control" />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <Skeleton className="aspect-video w-full" rounded="rounded-2xl" />
          <div className="min-w-0">
            <Skeleton className="h-9 w-3/4" />
            <SkeletonText lines={5} className="mt-4" />
          </div>
        </div>
      </LoadingRegion>
    </main>
  );
}
