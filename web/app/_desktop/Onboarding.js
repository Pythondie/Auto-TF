"use client";

// Huong dan nhap mon 3 buoc - hien 1 lan o lan ghe dau (localStorage + cookie du phong, xem _lib/onboarding).
// Tai rieng (lazy) sau khi trang da ve xong -> khong anh huong LCP / bundle trang dau.
// KHONG chan thao tac: the noi goc duoi (khong nen mo, khong bay focus) -> van bam sanh / mo ung dung binh thuong.
// Esc / "Bỏ qua" / dong = da xem.
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Command, Flame, MousePointerClick, Palette, ScrollText, X } from "lucide-react";
import Link from "next/link";
import Button from "../_ui/Button";
import ThemeSwitcher from "../_theme/ThemeSwitcher";
import { markOnboarded } from "../_lib/onboarding";

const Kbd = ({ children }) => (
  <kbd className="rounded border border-white/15 bg-white/[0.05] px-1.5 py-0.5 font-mono text-xs text-stone-200">{children}</kbd>
);

const STEPS = [
  {
    icon: Flame,
    title: "Chào mừng tới Website của Trọng Đại",
    description: "Mọi tiện ích bạn cần mỗi ngày, gói gọn trong một trang web.",
    body: (
      <ul className="space-y-3">
        <li className="flex gap-3">
          <ScrollText className="mt-0.5 size-4 shrink-0 text-accent-300" aria-hidden="true" />
          <span>Mỗi ngày Hầu Tước Tro Tàn để lại một <strong className="text-stone-100">Lời sấm</strong> ở sảnh.</span>
        </li>
        <li className="flex gap-3">
          <MousePointerClick className="mt-0.5 size-4 shrink-0 text-accent-300" aria-hidden="true" />
          <span><strong className="text-stone-100">Tử vi, Tarot, xem ngày tốt</strong>, AI viết, ghi chú, Pomodoro, giá vàng, tỷ giá, rạp phim, trạm game… mỗi thứ là một cửa sổ.</span>
        </li>
        <li className="flex gap-3">
          <Flame className="mt-0.5 size-4 shrink-0 text-accent-300" aria-hidden="true" />
          <span>Không cần tài khoản. Dữ liệu nằm trên máy bạn.</span>
        </li>
      </ul>
    ),
  },
  {
    icon: Command,
    title: "Mở ứng dụng, gọi lệnh",
    description: "Chạm biểu tượng ở sảnh hoặc trên Dock để mở cửa sổ.",
    body: (
      <ul className="space-y-3">
        <li className="flex flex-wrap items-center gap-2">
          <Kbd>Ctrl</Kbd>+<Kbd>K</Kbd>
          <span>Bảng lệnh: tìm ứng dụng, lệnh, dán link phim hay gõ phép tính.</span>
        </li>
        <li className="flex flex-wrap items-center gap-2">
          <Kbd>↑</Kbd><Kbd>↓</Kbd><Kbd>Enter</Kbd>
          <span>Chọn và chạy. <Kbd>Esc</Kbd> để đóng.</span>
        </li>
        <li>Gõ không dấu cũng được: “rap phim” sẽ tìm ra “Rạp phim”.</li>
      </ul>
    ),
  },
  {
    icon: Palette,
    title: "Chọn giao diện",
    description: "Bốn phong cách, đổi tức thì. Có thể đổi lại trong Hệ thống.",
    body: <ThemeSwitcher compact />,
  },
];

export default function Onboarding({ onDone }) {
  const [step, setStep] = useState(0);
  // Dien thoai: the gon (tieu de + mo ta + nut) de khong che noi dung sanh; "Xem chi tiết" mo phan than buoc
  const [more, setMore] = useState(false);
  const last = step === STEPS.length - 1;
  const s = STEPS[step];
  const Icon = s.icon;

  const finish = () => {
    markOnboarded();
    onDone?.();
  };

  // Esc dong the (chi khi focus khong nam trong o nhap / cua so khac dang dung Esc)
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, select, dialog, [role=dialog][aria-modal=true]")) return;
      markOnboarded();
      onDone?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDone]);

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-labelledby="onb-title"
      aria-describedby="onb-desc"
      data-testid="onboarding"
      className="lg lg-2 fixed inset-x-3 bottom-24 z-[60] max-h-[60dvh] overflow-y-auto rounded-[var(--glass-radius-lg)] p-4 text-sm text-stone-300 shadow-2xl motion-safe:animate-fade-in sm:inset-x-auto sm:right-6 sm:w-[24rem]"
    >
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 size-5 shrink-0 text-accent-300" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-stone-500">Bước {step + 1} / {STEPS.length}</p>
          <h2 id="onb-title" className="mt-1 text-base font-medium text-stone-100">{s.title}</h2>
          <p id="onb-desc" className="mt-1 text-stone-400">{s.description}</p>
        </div>
        <button type="button" onClick={finish} aria-label="Đóng hướng dẫn" data-testid="onboarding-close"
          className="-mr-1 -mt-1 grid size-11 shrink-0 place-items-center rounded-full text-stone-400 transition-colors hover:bg-white/[0.07] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} aria-controls="onb-body"
        className="mt-1 inline-flex min-h-11 items-center text-xs text-accent-300 underline underline-offset-2 sm:hidden">
        {more ? "Thu gọn" : "Xem chi tiết"}
      </button>
      <div id="onb-body" key={step} data-testid={`onboarding-step-${step + 1}`} className={`mt-3 leading-relaxed motion-safe:animate-fade-in ${more ? "" : "max-sm:hidden"}`} aria-live="polite">
        {s.body}
        {last && (
          <p className="mt-4 text-xs text-stone-400">
            Muốn biết thêm? Đọc trang <Link href="/gioi-thieu" prefetch={false} className="text-accent-300 underline underline-offset-2 hover:text-accent-200">Giới thiệu</Link>.
          </p>
        )}
      </div>

      <div className="mt-2 flex items-center gap-2 sm:mt-4">
        <span className="mr-auto flex items-center gap-2" aria-label={`Bước ${step + 1} trên ${STEPS.length}`} role="img">
          {STEPS.map((x, i) => (
            <span key={x.title} aria-hidden="true"
              className={`h-1.5 rounded-full transition-[width,background-color] duration-200 ease-[var(--ease-standard)] ${i === step ? "w-5 bg-accent-400" : "w-1.5 bg-white/20"}`} />
          ))}
        </span>
        {step === 0
          ? <Button variant="ghost" onClick={finish} data-testid="onboarding-skip">Bỏ qua</Button>
          : <Button variant="ghost" onClick={() => setStep(step - 1)} icon={ArrowLeft}>Quay lại</Button>}
        <Button
          variant="primary"
          data-testid="onboarding-next"
          iconRight={last ? undefined : ArrowRight}
          onClick={() => (last ? finish() : setStep(step + 1))}
        >
          {last ? "Bắt đầu" : "Tiếp theo"}
        </Button>
      </div>
    </aside>
  );
}
