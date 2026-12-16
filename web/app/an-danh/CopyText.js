"use client";

// Nut sao chep dia chi chrome://extensions... (trinh duyet CHAN mo lien ket chrome:// tu trang web -> phai dan tay).
import { useState } from "react";
import { Check, Copy } from "lucide-react";

export default function CopyText({ text, label }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1800);
    } catch {
      setDone(false);
    }
  };
  // Ten doc cho trinh doc man hinh BAT DAU bang chu dang hien (WCAG 2.5.3) -> khong dung aria-label rieng
  return (
    <>
      <button
        type="button"
        onClick={copy}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/15 px-3 py-1 font-mono text-xs text-stone-100 transition-colors hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
      >
        {text}
        <span className="sr-only"> – sao chép {label || "địa chỉ"}</span>
        {done ? <Check className="size-3.5 text-emerald-300" aria-hidden="true" /> : <Copy className="size-3.5 text-stone-400" aria-hidden="true" />}
      </button>
      <span className="sr-only" role="status">{done ? "Đã sao chép" : ""}</span>
    </>
  );
}
