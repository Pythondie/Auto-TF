// Chan trang dung chung cho cac trang con (Gioi thieu, Tai khoan, Quyen gop, Rap phim, Tram Game, trang phap ly).
// Khong hook / state -> dung duoc o ca server lan client component.
import Link from "next/link";
import { BETA_NOTE, REFERENCE_NOTE } from "./site-notes";

const LINKS = [
  { href: "/", label: "Trang chủ" },
  { href: "/gioi-thieu", label: "Giới thiệu" },
  { href: "/tai-chinh", label: "Công cụ tài chính" },
  { href: "/tai-khoan", label: "Tài khoản" },
  { href: "/nhan-tin", label: "Bản tin sáng" },
  { href: "/canh-bao", label: "Cảnh báo giá" },
  { href: "/quyen-gop", label: "Quyên góp" },
  { href: "/dieu-khoan", label: "Điều khoản sử dụng" },
  { href: "/chinh-sach-bao-mat", label: "Chính sách quyền riêng tư" },
  { href: "/ho-tro", label: "Hỗ trợ" },
];

export default function SiteFooter({ className = "" }) {
  return (
    <footer className={`border-t border-[var(--hairline)] pt-6 text-xs text-stone-500 ${className}`}>
      <nav aria-label="Liên kết chân trang" className="flex flex-wrap items-center gap-x-1 gap-y-1">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} prefetch={false}
            className="inline-flex min-h-11 items-center rounded px-2 text-stone-400 underline-offset-4 hover:text-accent-100 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
            {l.label}
          </Link>
        ))}
      </nav>
      <p className="mt-2 px-2 leading-relaxed text-stone-400">{BETA_NOTE} {REFERENCE_NOTE}</p>
      <p className="mt-1 px-2">© Website của Trọng Đại · Mọi tiện ích trong một trang web</p>
    </footer>
  );
}
