"use client";

// Dong ho Desktop (gio Viet Nam): gio:phut lon kieu serif co dien + quang neon tim, ngay thang ben duoi.
// Luon la gio Viet Nam (mui gio co dinh) -> server render san dung chu so (LCP ngay luc ve dau tien, khong cho JS);
// lech phut khi hydrate (hiem) duoc bo qua bang suppressHydrationWarning roi client cap nhat theo phut.
import { useEffect, useState } from "react";

const TZ = "Asia/Ho_Chi_Minh";
const timeFmt = new Intl.DateTimeFormat("vi-VN", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });
const dateFmt = new Intl.DateTimeFormat("vi-VN", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });

export default function Clock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timer = 0;
    const tick = () => {
      const d = new Date();
      setNow(d);
      timer = setTimeout(tick, 60_000 - (d.getSeconds() * 1000 + d.getMilliseconds()) + 50); // dung dau phut
    };
    tick();
    const onVisible = () => { if (!document.hidden) { clearTimeout(timer); tick(); } };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const [hh, mm] = timeFmt.format(now).split(":");
  const date = dateFmt.format(now);

  return (
    <div data-testid="desktop-clock" className="select-none">
      <time suppressHydrationWarning dateTime={now.toISOString()} className="text-neon block font-display text-display font-light leading-none tracking-[-0.03em] lining-nums tabular-nums">
        {hh}
        <span className="mx-1 inline-block text-accent-300/80 motion-safe:animate-pulse">:</span>
        {mm}
      </time>
      <p suppressHydrationWarning className="mt-3 text-sm font-light uppercase tracking-[0.32em] text-stone-400 first-letter:uppercase">{date}</p>
    </div>
  );
}
