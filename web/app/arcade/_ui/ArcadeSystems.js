// Gioi thieu cho khach / thanh vien thuong: danh sach he may + cach choi (thuan server, khong JS).
import { FileUp, Gamepad2, MonitorPlay } from "lucide-react";
import { ARCADE_SYSTEMS } from "@/lib/arcade";

const STEPS = [
  { icon: FileUp, title: "Chọn ROM trên máy", text: "File nằm trên thiết bị của bạn, không tải lên máy chủ." },
  { icon: MonitorPlay, title: "Tự nhận hệ máy", text: "Nhận theo đuôi file, kiểm tra header trước khi chạy." },
  { icon: Gamepad2, title: "Chơi ngay", text: "Bàn phím, tay cầm USB/Bluetooth hoặc tay cầm ảo trên điện thoại." },
];

export default function ArcadeSystems() {
  return (
    <section className="mt-10 space-y-8" data-testid="arcade-systems" aria-labelledby="arcade-systems-title">
      <div>
        <h2 id="arcade-systems-title" className="font-display text-2xl text-stone-100">{ARCADE_SYSTEMS.length} hệ máy được hỗ trợ</h2>
        <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {ARCADE_SYSTEMS.map((s) => (
            <li key={s.core} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
              <p className="truncate text-sm text-stone-200">{s.label}</p>
              <p className="mt-0.5 truncate font-mono text-xs text-stone-500">{s.exts.map((e) => `.${e}`).join(" ")}</p>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h2 className="font-display text-2xl text-stone-100">Cách chơi</h2>
        <ol className="mt-4 grid gap-2 sm:grid-cols-3">
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <p className="flex items-center gap-2 text-sm text-stone-200">
                <Icon className="size-4 text-stone-400" aria-hidden="true" /> {i + 1}. {title}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-stone-400">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
