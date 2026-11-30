"use client";

// Man hinh khi mo ung dung (chunk rieng dang tai) va khi tai chunk loi -> thong bao + Thu lai.
import { AppSkeleton, ErrorState } from "../_ui/States";

export default function AppFallback({ error, onRetry }) {
  if (!error) return <AppSkeleton />;
  return (
    <ErrorState
      title="Cánh cửa chưa chịu mở"
      description="Không tải được ứng dụng – có thể mạng chập chờn hoặc trang vừa có bản mới."
      onRetry={onRetry}
      className="h-full"
    />
  );
}
