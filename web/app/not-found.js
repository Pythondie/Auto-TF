// 404 - trang khong ton tai (Next tra ma 404). Server component.
// Next nap file nay cung MOI trang -> khong dung next/link / icon lucide (deu la client component, them ~8KB JS
// vao lan tai dau). <a> thuong: trang 404 hiem khi duoc bam, tai lai toan trang la du.
import ErrorPage from "./_ui/ErrorPage";
import { buttonClass } from "./_ui/Button";

export const metadata = { title: "Không tìm thấy trang", robots: { index: false, follow: true } };

export default function NotFound() {
  return (
    <ErrorPage
      code="404"
      kicker="Lạc lối · 404"
      title="Lối này đã hóa tro"
      message="Trang bạn tìm không tồn tại, hoặc đã bị gió đêm cuốn đi. Hãy quay về sảnh, hoặc nhấn Ctrl + K để tìm thứ bạn cần."
      quote="Kẻ lạc đường chưa hẳn đã mất, chỉ là chưa thấy ngọn nến kế tiếp."
      testId="not-found"
    >
      {/* <a> thuong co chu dich (xem dau file): next/link them JS client vao MOI trang */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/" className={buttonClass({ variant: "primary" })}>Về sảnh</a>
      <a href="/gioi-thieu" className={buttonClass({ variant: "secondary" })}>Giới thiệu</a>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/cinema" className={buttonClass({ variant: "ghost" })}>Rạp phim</a>
    </ErrorPage>
  );
}
