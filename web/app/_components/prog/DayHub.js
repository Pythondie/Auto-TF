// Muc luc trang luu tru theo ngay (/gia-vang/ngay, /ty-gia/ngay): moi ngay co ban chup that -> 1 lien ket, nhom theo thang.
// Server component, khong JS client.
import Link from "next/link";
import ToolShell from "../tools/ToolShell";
import { GlassPanel } from "../glass";
import { groupByMonth, slugOfDay, viDate, weekday } from "@/lib/seo/programmatic/daily";

const H2 = "font-display text-2xl text-stone-100";

export default function DayHub({ kind, days }) {
  const gold = kind === "gold";
  const base = gold ? "/gia-vang/ngay" : "/ty-gia/ngay";
  const months = groupByMonth(days);
  return (
    <ToolShell
      kicker={gold ? "Lịch sử giá vàng" : "Lịch sử tỷ giá"}
      title={gold ? "Giá vàng theo ngày" : "Tỷ giá theo ngày"}
      crumbs={[{ name: gold ? "Giá vàng" : "Tỷ giá", href: gold ? "/gia-vang" : "/ty-gia" }, { name: "Theo ngày" }]}
    >
      <p className="max-w-3xl text-lg leading-relaxed text-stone-300">
        {gold
          ? "Bảng giá vàng SJC, nhẫn trơn 999.9, vàng nữ trang và vàng thế giới chốt cuối mỗi ngày, lưu tự động từ bảng giá công khai. Chọn một ngày để xem giá mua vào, bán ra và mức tăng giảm so với ngày trước."
          : "Bảng tỷ giá Vietcombank (USD, EUR, JPY… ) và giá USD tại BIDV, Techcombank, VietinBank chốt cuối mỗi ngày, lưu tự động. Chọn một ngày để xem tỷ giá mua, bán và mức thay đổi so với ngày trước."}
      </p>
      {months.length === 0 ? (
        <p className="mt-8 text-stone-400">Chưa có ngày nào được lưu – kho lịch sử đang tích lũy, vui lòng quay lại sau.</p>
      ) : (
        <div className="mt-8 grid gap-6">
          {months.map((m) => (
            <GlassPanel key={m.key} aria-labelledby={`m-${m.key}`} className="p-4 sm:p-6">
              <div className="relative z-10">
                <h2 id={`m-${m.key}`} className={H2}>{m.label}</h2>
                <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                  {m.days.map((d) => (
                    <li key={d}>
                      <Link prefetch={false} href={`${base}/${slugOfDay(d)}`} className="flex min-h-11 flex-col justify-center rounded-xl border border-white/10 px-3 py-2 text-sm text-stone-200 transition-colors hover:bg-white/[0.07] hover:text-accent-100">
                        <span className="tabular-nums">{viDate(d)}</span>
                        <span className="text-xs text-stone-500">{weekday(d)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </GlassPanel>
          ))}
        </div>
      )}
      <p className="mt-8 text-sm text-stone-400">
        Xem giá hiện tại: <Link prefetch={false} href={gold ? "/gia-vang" : "/ty-gia"} className="text-accent-200 underline underline-offset-4">{gold ? "giá vàng hôm nay" : "tỷ giá hôm nay"}</Link> · nhận tin khi giá chạm mức: <Link prefetch={false} href="/canh-bao" className="text-accent-200 underline underline-offset-4">cảnh báo giá</Link>
      </p>
    </ToolShell>
  );
}
