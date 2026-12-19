// /ung-dung - trang dong goi "ban cua hang" (Microsoft Store qua PWABuilder, Google Play qua TWA - android-store/).
// Trang nay tro <link rel="manifest"> toi /store.webmanifest (start_url "/?ch=store") thay cho manifest chinh:
// dan https://diejj.vercel.app/ung-dung vao PWABuilder -> goi cai dat mo dung ban cua hang (xem lib/store-channel.js).
// Khong index (trang ky thuat), noi dung that render tu server.
import Link from "next/link";
import { CinemaShell } from "../cinema/_ui/ui";
import { pageMeta } from "@/lib/seo";
import { STORE_START_URL } from "@/lib/store-channel";

export const metadata = {
  ...pageMeta({
    title: "Ứng dụng Diejj134",
    description: "Ứng dụng Diejj134 cho Windows và Android: giá vàng, tỷ giá, lãi suất, ngày tốt, Tarot, Kinh Dịch, ghi chú, Pomodoro, máy tính – miễn phí.",
    path: "/ung-dung",
    index: false,
  }),
  manifest: "/store.webmanifest",
};

const FEATURES = [
  { t: "Giá vàng · Tỷ giá · Lãi suất", d: "SJC, nhẫn trơn, vàng thế giới, ngoại tệ, lãi suất tiết kiệm – luôn ghi rõ nguồn và giờ cập nhật." },
  { t: "Ngày tốt · Lịch vạn sự", d: "Giờ hoàng đạo, chọn ngày theo việc, âm lịch, hợp tuổi." },
  { t: "Tarot · Kinh Dịch · Quẻ sáng", d: "Trải bài, gieo quẻ, nhật ký quẻ mỗi sáng." },
  { t: "Ghi chú · Việc cần làm · Pomodoro", d: "Lưu ngay trên máy bạn, không bắt buộc tài khoản." },
  { t: "Máy tính · Đổi đơn vị", d: "Máy tính hệ cơ số, đổi chiều dài, khối lượng, diện tích, nhiệt độ…" },
];

export default function AppPage() {
  return (
    <CinemaShell kicker="Diejj134" title="Ứng dụng Diejj134">
      <div className="max-w-3xl">
        <p className="text-base leading-relaxed text-stone-300">
          Bản ứng dụng gọn của website dành cho cửa hàng ứng dụng (Microsoft Store, Google Play): chỉ gồm các tiện ích hằng ngày, miễn phí, không quảng cáo bật lên.
        </p>
        <ul className="mt-6 space-y-2">
          {FEATURES.map((f) => (
            <li key={f.t} className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
              <p className="font-medium text-stone-100">{f.t}</p>
              <p className="mt-1 text-sm leading-relaxed text-stone-300">{f.d}</p>
            </li>
          ))}
        </ul>
        <p className="mt-6">
          <a href={STORE_START_URL} data-testid="store-open"
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-white/15 bg-white/[0.08] px-5 py-2 text-sm font-medium text-stone-100 transition-colors hover:bg-white/[0.14]">
            Mở bản ứng dụng
          </a>
        </p>
        <p className="mt-6 text-sm text-stone-400">
          Xem <Link href="/chinh-sach-bao-mat" prefetch={false} className="text-accent-200 underline underline-offset-4 hover:text-accent-100">Chính sách quyền riêng tư</Link> và{" "}
          <Link href="/dieu-khoan" prefetch={false} className="text-accent-200 underline underline-offset-4 hover:text-accent-100">Điều khoản sử dụng</Link>.
        </p>
      </div>
    </CinemaShell>
  );
}
