"use client";

// Giao dien day du cua trang loi cap route ("500") - tai lazy tu app/error.js chi khi co loi that.
import { House, RotateCw } from "lucide-react";
import ErrorPage from "./ErrorPage";
import Button, { buttonClass } from "./Button";

export default function RouteErrorView({ error, reset }) {
  return (
    <ErrorPage
      code="500"
      kicker="Sự cố · 500"
      title="Ngọn nến vừa tắt giữa chừng"
      message="Có điều gì đó trục trặc khi dựng trang này. Dữ liệu của bạn vẫn an toàn trên máy. Thử lại nhé, nếu vẫn lỗi hãy về sảnh."
      quote="Lửa tắt thì thắp lại. Tro tàn chưa bao giờ là kết thúc."
      detail={error?.digest ? `Mã sự cố: ${error.digest}` : undefined}
      testId="route-error"
    >
      <Button variant="primary" icon={RotateCw} onClick={() => reset()} data-testid="route-error-retry">Thử lại</Button>
      {/* Tai lai toan trang co chu dich: xoa sach trang thai client vua gay loi */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/" className={buttonClass({ variant: "secondary" })}>
        <House className="size-4" aria-hidden="true" /> Về sảnh
      </a>
    </ErrorPage>
  );
}
