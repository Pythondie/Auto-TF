"use client";

// Dong ho Desktop (gio Viet Nam): gio:phut lon kieu serif co dien + quang neon tim, ngay thang ben duoi.
// Server khong biet gio cua nguoi xem -> chi hien sau khi mount (tranh lech hydrate), tu can theo phut.
import { useEffect, useState } from "react";

const TZ = "Asia/Ho_Chi_Minh";
const timeFmt = new Intl.DateTimeFormat("vi-VN", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });
const dateFmt = new Intl.DateTimeFormat("vi-VN", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });

export default function Clock() {
  const [now, setNow] = useState(null);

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

  const [hh, mm] = now ? timeFmt.format(now).split(":") : ["--", "--"];
  const date = now ? dateFmt.format(now) : "";

  return (
    <div data-testid="desktop-clock" className={`select-none transition-opacity duration-700 ${now ? "opacity-100" : "opacity-0"}`}>
      <time dateTime={now?.toISOString()} className="text-neon block font-serif text-[5.5rem] font-light leading-none tracking-[-0.03em] tabular-nums sm:text-[7.5rem]">
        {hh}
        <span className="mx-1 inline-block text-[#e9c46a]/80 motion-safe:animate-pulse">:</span>
        {mm}
      </time>
      <p className="mt-3 text-sm font-light uppercase tracking-[0.32em] text-stone-400 first-letter:uppercase">{date}</p>
    </div>
  );
}
