import RouteSkeleton from "../_ui/RouteSkeleton";

export default function Loading() {
  return <RouteSkeleton label="Đang tải bảng giá…" cards={3} columns="md:grid-cols-3" />;
}
