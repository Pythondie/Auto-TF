"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { RotateCw } from "lucide-react";

/** Tai lai du lieu server cua trang hien tai (khong tai lai ca trang). */
export default function RetryButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} onClick={() => start(() => router.refresh())}
      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-sm text-stone-200 outline-none transition hover:border-white/25 focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:opacity-60">
      <RotateCw className={`size-4 ${pending ? "animate-spin" : ""}`} aria-hidden="true" /> Thử lại
    </button>
  );
}
