import RouteSkeleton from "../_ui/RouteSkeleton";

export default function Loading() {
  return <RouteSkeleton label="Đang mở trang giới thiệu…" cards={4} columns="sm:grid-cols-2" />;
}
