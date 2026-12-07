"use client";

// Mo ta phim: gioi han 4 dong + nut "Xem thêm" (chi hien khi that su bi cat).
import { useEffect, useRef, useState } from "react";

export default function Description({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [clipped, setClipped] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const check = () => setClipped(el.scrollHeight - el.clientHeight > 2);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text]);
  if (!text) return <p className="text-sm text-stone-400">Phim chưa có mô tả.</p>;
  return (
    <div>
      <p ref={ref} id="phim-mo-ta" className={`whitespace-pre-line break-words text-sm leading-relaxed text-stone-300 ${open ? "" : "line-clamp-4"}`}>{text}</p>
      {(clipped || open) && (
        <button type="button" aria-expanded={open} aria-controls="phim-mo-ta" onClick={() => setOpen((v) => !v)}
          className="mt-1 inline-flex min-h-10 items-center rounded-lg px-1 text-sm font-semibold text-accent-100 outline-none hover:text-accent-50 focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
          {open ? "Thu gọn" : "Xem thêm"}
        </button>
      )}
    </div>
  );
}
