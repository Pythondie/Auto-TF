"use client";

// Anh san pham Goc Deal: tai luoi (lazy), khong gui Referer, loi / trong -> o thay the Dark Gothic (khong tai them file).
// Chi nhan https:// (safeHref) - du lieu cu trong localStorage bi sua tay cung khong chen duoc data:/javascript:.
import { useState } from "react";
import { Gem } from "lucide-react";
import { safeHref } from "@/lib/affiliate-rules";

export default function DealImage({ src, alt = "", className = "", iconClass = "size-8", testId }) {
  const href = safeHref(src);
  const [failed, setFailed] = useState(null); // src da loi (doi src -> thu lai)
  if (!href || failed === href) {
    return (
      <span
        role="img"
        aria-label={alt ? `${alt} (chưa có ảnh)` : "Chưa có ảnh"}
        data-testid={testId ? `${testId}-fallback` : undefined}
        className={`relative grid place-items-center overflow-hidden bg-[radial-gradient(circle_at_30%_20%,color-mix(in_srgb,var(--glow-color)_28%,transparent),transparent_65%),linear-gradient(160deg,rgba(255,255,255,0.06),rgba(0,0,0,0.35))] ${className}`}
      >
        <Gem className={`${iconClass} text-accent-300/70 drop-shadow-[0_0_12px_currentColor]`} strokeWidth={1.25} aria-hidden="true" />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={href}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      draggable={false}
      onError={() => setFailed(href)}
      data-testid={testId}
      className={`object-cover ${className}`}
    />
  );
}
