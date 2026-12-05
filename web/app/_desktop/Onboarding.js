"use client";

// Huong dan nhap mon 3 buoc - hien 1 lan o lan ghe dau (localStorage + cookie du phong, xem _lib/onboarding).
// Tai rieng (lazy) sau khi trang da ve xong -> khong anh huong LCP / bundle trang dau.
// Dung Modal goc (<dialog>: bay focus, Esc, nen inert, scale+fade). Esc / bam nen / "Bỏ qua" = da xem.
import { useState } from "react";
import { ArrowLeft, ArrowRight, Command, Flame, MousePointerClick, Palette, ScrollText } from "lucide-react";
import Modal from "../_ui/Modal";
import Button from "../_ui/Button";
import ThemeSwitcher from "../_theme/ThemeSwitcher";
import { markOnboarded } from "../_lib/onboarding";

const Kbd = ({ children }) => (
  <kbd className="rounded border border-white/15 bg-white/[0.05] px-1.5 py-0.5 font-mono text-xs text-stone-200">{children}</kbd>
);

const STEPS = [
  {
    icon: Flame,
    title: "Chào mừng tới Tộc vinhuni",
    description: "Cloud Phone Android và một hệ điều hành nhỏ ngay trong trình duyệt.",
    body: (
      <ul className="space-y-3">
        <li className="flex gap-3">
          <ScrollText className="mt-0.5 size-4 shrink-0 text-accent-300" aria-hidden="true" />
          <span>Mỗi ngày Hầu Tước Tro Tàn để lại một <strong className="text-stone-100">Lời sấm</strong> ở sảnh.</span>
        </li>
        <li className="flex gap-3">
          <MousePointerClick className="mt-0.5 size-4 shrink-0 text-accent-300" aria-hidden="true" />
          <span><strong className="text-stone-100">Cloud Phone</strong>: điện thoại Android 14 thật trên đám mây, mở trong ứng dụng Điện thoại ảo. Kèm Rạp phim, Máy tính, Kho dữ liệu…</span>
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
  const [open, setOpen] = useState(true);
  const [step, setStep] = useState(0);
  const last = step === STEPS.length - 1;
  const s = STEPS[step];

  const finish = () => {
    markOnboarded();
    setOpen(false);
    setTimeout(() => onDone?.(), 260); // cho hieu ung dong
  };

  return (
    <Modal
      open={open}
      onClose={finish}
      title={s.title}
      description={s.description}
      icon={s.icon}
      size="md"
      initialFocus="[data-onb-next]"
      footer={(
        <>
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
            data-onb-next=""
            data-testid="onboarding-next"
            iconRight={last ? undefined : ArrowRight}
            onClick={() => (last ? finish() : setStep(step + 1))}
          >
            {last ? "Bắt đầu" : "Tiếp theo"}
          </Button>
        </>
      )}
    >
      <div key={step} data-testid={`onboarding-step-${step + 1}`} className="motion-safe:animate-fade-in" aria-live="polite">
        <p className="mb-3 font-mono text-xs uppercase tracking-[0.3em] text-stone-500">Bước {step + 1} / {STEPS.length}</p>
        {s.body}
        {last && (
          <p className="mt-4 text-xs text-stone-400">
            Muốn biết thêm? Đọc trang <a href="/gioi-thieu" className="text-accent-300 underline underline-offset-2 hover:text-accent-200">Giới thiệu</a>.
          </p>
        )}
      </div>
    </Modal>
  );
}
