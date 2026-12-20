"use client";
// 1 o quang cao AdSense co dinh (responsive). Chi render khi server truyen client + slot (lib/ads). Khong dung style
// inline (CSP style-src khong co 'unsafe-inline') -> class "block". An trong ban cua hang qua [data-store-hide].
import { useEffect, useRef } from "react";

export default function AdSlot({ client, slot, className = "" }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || el.dataset.adsbygoogleStatus || document.documentElement.getAttribute("data-ch")) return;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // script chua nap / bi chan -> bo qua, o trong
    }
  }, []);
  if (!client || !slot) return null;
  return (
    <aside aria-label="Quảng cáo" data-store-hide="" className={`my-8 min-h-[100px] ${className}`}>
      <ins ref={ref} className="adsbygoogle block" data-ad-client={client} data-ad-slot={slot} data-ad-format="auto" data-full-width-responsive="true" />
    </aside>
  );
}
