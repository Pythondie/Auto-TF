"use client";

// Ung dung "Automation Control": toan bo the workflow GitHub Actions (deploy, CI, bao tri tu dong, Lighthouse...)
// chuyen tu man hinh chinh vao cua so rieng. Giu nguyen logic cu (Dashboard: dang nhap OTP Telegram,
// chay / huy run, lich tu dong, smart polling) - chi doi vo boc.
import Dashboard from "../Dashboard";

export default function AutomationControl() {
  return (
    // [contain:layout]: ngan keo "Lich su run" (position: fixed) bam theo khung cua so thay vi ca man hinh.
    // @container: the workflow xep cot theo be rong cua so (container query).
    <div className="relative h-full [contain:layout]" data-testid="automation-app">
      <div className="@container h-full overflow-y-auto overscroll-contain px-4 py-5 sm:px-6 sm:py-6">
        <Dashboard />
      </div>
    </div>
  );
}
