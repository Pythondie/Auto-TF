"use client";

// Scrolltide - ke chuyen bang cuon trang tren Sanh: "Một ngày" theo DONG HO (ban sac cua Sanh), moi khung gio mot
// viec that cua site: 07:00 Que sang -> 09:30 Gia vang -> 14:00 AI Viet -> 20:00 Ngay tot -> 22:30 Tarot -> hen sang mai
// (Ban tin sang / Ung ho). Moi chuong co "hien vat" rieng (la bai, phieu gia, cau lenh, to lich, bo bai) -> khong phai
// day the giong het nhau; so lieu hom nay lay tu server (lib/home-story), khong ghi cung gia vang / ty gia.
//
// Chuyen dong (app/scrolltide.css): CSS scroll-driven (animation-timeline: view()), khong thu vien; chi bat khi JS dat
// html[data-tide] (useScrolltide). Trinh duyet chua ho tro -> IntersectionObserver. prefers-reduced-motion / may yeu
// (glass tier 3) / tat JS / JS loi -> noi dung hien ngay, day du, bam duoc. Chi doi opacity + translate -> khong CLS; nam duoi man hinh dau -> khong anh
// huong LCP (Loi sam hom nay).
import { useEffect, useRef } from "react";
import Link from "next/link";
import { BookHeart, CalendarDays, Coins, HeartHandshake, PenLine, Send, Sparkles } from "lucide-react";
import { buttonClass } from "../_ui/Button";
import AppLink from "./AppLink";

const BOX = "tide-art mt-3 rounded-2xl border border-white/10 bg-black/45";
const HALO = "[text-shadow:0_1px_6px_var(--text-halo)]";

/**
 * Bat hieu ung (dat html[data-tide]) - KHONG goi duoc (tat JS, JS loi) thi noi dung hien day du (scrolltide.css chi an
 * khi co data-tide). Bo qua khi giam chuyen dong / may yeu (glass tier 3).
 *  - Co scroll-driven: data-tide="sd" (CSS tu lo theo vi tri cuon) + LUOI AN TOAN: sau khi dung cuon, neu mot chuong
 *    nam tron trong man hinh ma van gan nhu trong suot (timeline hong tren trinh duyet that) -> go data-tide -> hien ngay.
 *  - Khong co: data-tide="io" + IntersectionObserver (root = viewport: trang cuon bang cua so, xem scroll-smoke.mjs).
 */
function useScrolltide(ref) {
  useEffect(() => {
    const root = ref.current;
    const html = document.documentElement;
    if (!root || typeof window === "undefined") return undefined;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || html.dataset.glassTier === "3") return undefined;
    const items = [...root.querySelectorAll(".tide-reveal")];
    const off = () => { delete html.dataset.tide; };

    if (window.CSS?.supports?.("animation-timeline: view()")) {
      let t = 0;
      const check = () => {
        const vh = window.innerHeight;
        const broken = items.some((el) => {
          const r = el.getBoundingClientRect();
          return r.height > 0 && r.top >= 0 && r.bottom <= vh && Number(getComputedStyle(el).opacity) < 0.2;
        });
        if (broken) { off(); window.removeEventListener("scroll", onScroll); }
      };
      const onScroll = () => { clearTimeout(t); t = setTimeout(check, 400); };
      html.dataset.tide = "sd";
      window.addEventListener("scroll", onScroll, { passive: true });
      return () => { clearTimeout(t); window.removeEventListener("scroll", onScroll); off(); };
    }

    if (!("IntersectionObserver" in window)) return undefined;
    // Phan tu dang trong man hinh: hien ngay (khong nhay mat roi hien lai)
    for (const el of items) if (el.getBoundingClientRect().top < window.innerHeight) el.setAttribute("data-tide-on", "");
    html.dataset.tide = "io";
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.setAttribute("data-tide-on", "");
        io.unobserve(e.target);
      }
    }, { rootMargin: "0px 0px -12% 0px" });
    for (const el of items) if (!el.hasAttribute("data-tide-on")) io.observe(el);
    return () => { io.disconnect(); off(); };
  }, [ref]);
}

function Chapter({ id, time, label, icon: Icon, title, children, store = true }) {
  return (
    <li className="tide-reveal relative pb-12 last:pb-2" data-testid={`story-ch-${id}`} {...(store ? {} : { "data-store-hide": "" })}>
      <span aria-hidden="true" className="absolute -left-8 top-0.5 grid size-6 place-items-center rounded-full border border-white/20 bg-[rgb(8_12_24)] text-accent-200">
        {/* Vang sang khi chuong di qua giua man hinh (chi co khi bat hieu ung; mac dinh an - thuan trang tri) */}
        <span className="tide-glow pointer-events-none absolute -inset-1.5 rounded-full border border-accent-200/70 bg-accent-300/20 opacity-0 shadow-[0_0_18px_var(--glow-color)]" />
        <Icon className="relative size-3.5" strokeWidth={1.8} />
      </span>
      {/* Gio lon phia sau - parallax (trang tri, an voi trinh doc man hinh) */}
      <span aria-hidden="true" className="tide-drift pointer-events-none absolute -top-8 right-0 select-none font-mono text-8xl font-extralight tabular-nums text-white/[0.1]">{time.slice(0, 2)}</span>
      <p className={`font-mono text-xs uppercase tracking-[0.22em] text-stone-400 ${HALO}`}><time>{time}</time> · {label}</p>
      <h3 className={`mt-1 font-heading text-xl font-semibold text-stone-50 ${HALO}`}>{title}</h3>
      {children}
    </li>
  );
}

const ctaCls = buttonClass({ variant: "secondary", className: "mt-4" });

/** @param {{ story: ReturnType<typeof import("@/lib/home-story").homeStory> | null, onOpen: Function, onPrefetch: Function }} props */
export default function HomeStory({ story, onOpen, onPrefetch }) {
  const ref = useRef(null);
  useScrolltide(ref);
  const s = story;
  const open = (q, id, text, Icon) => (
    <AppLink q={q} onOpen={onOpen} onPrefetch={onPrefetch} testId={`story-cta-${id}`} className={ctaCls}>
      <Icon className="size-4" aria-hidden="true" /> {text}
    </AppLink>
  );

  return (
    <section ref={ref} aria-labelledby="story-h" data-testid="home-story" className="tide w-full max-w-md text-left">
      <div className="tide-reveal">
        <p className={`font-mono text-xs uppercase tracking-[0.22em] text-accent-200 ${HALO}`}>Từ 7 giờ sáng tới lúc tắt đèn</p>
        <h2 id="story-h" className={`mt-1 font-heading text-3xl font-semibold text-stone-50 ${HALO}`}>Một ngày trên Sảnh</h2>
        <p className={`mt-2 text-sm leading-relaxed text-stone-300 ${HALO}`}>
          Mỗi khung giờ có một việc quen thuộc, và một cửa sổ đã sẵn trên Sảnh cho việc đó. Cuộn xuống để đi hết một ngày.
        </p>
      </div>

      <ol className="tide-track relative mt-8 pl-8">
        {/* Truc thoi gian: lam day dan theo vi tri cuon (scroll-driven), tinh khi giam chuyen dong */}
        <span aria-hidden="true" className="absolute bottom-3 left-[11px] top-3 w-px bg-white/10">
          <span className="tide-progress block h-full w-full origin-top bg-gradient-to-b from-accent-200/80 to-amber-200/60" />
        </span>

        <Chapter id="quesang" time="07:00" label="Quẻ sáng" icon={BookHeart} title="Mở mắt, rút một lá">
          <p className={`mt-1.5 text-sm leading-relaxed text-stone-300 ${HALO}`}>
            Một lá Tarot cho buổi sáng, kèm tóm tắt ngày tốt – xấu và giờ hoàng đạo. Đọc xong trước khi uống hết cốc cà phê.
          </p>
          {s && (
            <div className={`${BOX} flex items-center gap-3 p-3`}>
              {/* Anh la bai Rider-Waite-Smith 1909 (public domain, co san trong public/tarot) - kich thuoc co dinh -> khong CLS, lazy */}
              <span className="h-[75px] w-11 shrink-0 overflow-hidden rounded-md border border-amber-200/40 bg-[rgb(14_20_38)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.card.img} alt={`Lá ${s.card.name}`} width={44} height={75} loading="lazy" decoding="async"
                  className={`h-full w-full object-cover ${s.card.reversed ? "rotate-180" : ""}`} />
              </span>
              <span className="min-w-0 text-sm">
                <span className="block text-xs text-stone-400">Quẻ chung hôm nay · {s.date}</span>
                <span className="block font-medium text-stone-100">{s.card.name}{s.card.reversed ? " (ngược)" : ""} <span className="text-xs italic text-stone-500">{s.card.en}</span></span>
                <span className="block text-xs text-stone-300">{s.card.keywords.join(" · ")}</span>
              </span>
            </div>
          )}
          {open({ app: "huyenhoc", tab: "quesang" }, "quesang", "Xem Quẻ sáng hôm nay", BookHeart)}
        </Chapter>

        <Chapter id="vang" time="09:30" label="Giá vàng" icon={Coins} title="Trước khi ra tiệm vàng">
          <p className={`mt-1.5 text-sm leading-relaxed text-stone-300 ${HALO}`}>
            Giá mua – bán, chênh lệch so với vàng thế giới, và ô tính nhanh tiền vàng. Nguồn chưa trả dữ liệu thì trang nói rõ, không tự điền số.
          </p>
          <dl className={`${BOX} divide-y divide-dashed divide-white/10 px-3 text-sm`}>
            {[["Vàng miếng SJC", "mua · bán"], ["Bảng giá theo nơi bán", "đồng / lượng"], ["Vàng thế giới", "quy đổi / lượng"]].map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-3 py-2">
                <dt className="text-stone-200">{k}</dt>
                <dd className="font-mono text-xs text-stone-400">{v}</dd>
              </div>
            ))}
            <p className="py-2 text-xs text-stone-400">Luôn ghi nguồn và giờ cập nhật – trang này không ghi sẵn con số nào.</p>
          </dl>
          <div className="flex flex-wrap gap-x-2">
            {open({ app: "tienich", tab: "vang" }, "vang", "Xem giá vàng", Coins)}
            <Link href="/canh-bao" prefetch={false} data-store-hide="" data-testid="story-cta-canhbao"
              className={buttonClass({ variant: "ghost", className: "mt-4" })}>Đặt cảnh báo giá</Link>
          </div>
        </Chapter>

        <Chapter id="aiwrite" time="14:00" label="AI Viết" icon={PenLine} title="Caption cho đơn chiều nay" store={false}>
          <p className={`mt-1.5 text-sm leading-relaxed text-stone-300 ${HALO}`}>
            Gõ yêu cầu bằng tiếng Việt, nhận 3 phương án caption, bản tóm tắt, bản dịch hoặc câu viết lại.{s?.writeFree ? ` Khách dùng miễn phí ${s.writeFree} lượt mỗi ngày.` : ""}
          </p>
          <figure className={`${BOX} p-3`}>
            <figcaption className="text-xs text-stone-400">Ví dụ yêu cầu</figcaption>
            <blockquote className="mt-1 font-mono text-sm leading-relaxed text-stone-100">“Viết caption bán bánh tráng trộn, giọng vui, có lời mời đặt hàng”</blockquote>
            <p className="mt-2 flex flex-wrap gap-1.5 text-xs text-stone-300">
              {["Caption", "Tóm tắt", "Dịch", "Viết lại"].map((t) => <span key={t} className="rounded-full border border-white/10 px-2 py-0.5">{t}</span>)}
            </p>
          </figure>
          {open({ app: "aiwrite" }, "aiwrite", "Mở AI Viết", PenLine)}
        </Chapter>

        <Chapter id="ngaytot" time="20:00" label="Ngày tốt" icon={CalendarDays} title="Cuối tuần chuyển nhà có hợp?">
          <p className={`mt-1.5 text-sm leading-relaxed text-stone-300 ${HALO}`}>
            Chọn việc – cưới hỏi, khai trương, chuyển nhà… – để lọc ngày đẹp trong 30 ngày tới 4 tháng tới, có xét tuổi xung. Theo lịch vạn sự dân gian, để tham khảo.
          </p>
          {s && (
            <div className={`${BOX} flex gap-3 p-3`}>
              <span className="flex w-16 shrink-0 flex-col items-center justify-center rounded-md border border-white/15 py-1.5 text-center">
                <span className="text-[10px] uppercase tracking-wider text-stone-400">Hôm nay</span>
                <span className="font-mono text-lg tabular-nums text-stone-50">{s.date}</span>
              </span>
              <span className="min-w-0 text-sm leading-snug">
                <span className="block text-stone-100">{s.weekday} · ngày {s.day.canChi} (âm {s.day.lunar})</span>
                <span className={`block text-xs ${s.day.good ? "text-emerald-200" : "text-stone-300"}`}>{s.day.good ? "Hoàng đạo" : "Hắc đạo"} {s.day.than} · {s.day.level}</span>
                <span className="block text-xs text-stone-400">Giờ tốt: {s.day.hours.join(", ")}…</span>
              </span>
            </div>
          )}
          {open({ app: "huyenhoc", tab: "ngaytot" }, "ngaytot", "Chọn ngày tốt", CalendarDays)}
        </Chapter>

        <Chapter id="tarot" time="22:30" label="Bói bài Tarot" icon={Sparkles} title="Một câu hỏi trước khi ngủ">
          <p className={`mt-1.5 text-sm leading-relaxed text-stone-300 ${HALO}`}>
            Bộ 78 lá Rider–Waite{s?.spreads ? `, ${s.spreads} kiểu trải từ 1 lá tới Celtic Cross` : ""}, nghĩa xuôi – ngược của từng lá. Để suy ngẫm, không phải lời tiên tri.
          </p>
          <div aria-hidden="true" className={`${BOX} relative flex h-24 items-center justify-center overflow-hidden`}>
            {["-rotate-12 -translate-x-8", "-rotate-3", "rotate-6 translate-x-8"].map((r) => (
              <span key={r} className={`absolute h-16 w-11 rounded-md border border-amber-200/35 bg-[rgb(14_20_38)] ${r}`}>
                <span className="absolute inset-1.5 rounded-sm border border-amber-200/20" />
              </span>
            ))}
          </div>
          {open({ app: "huyenhoc", tab: "tarot" }, "tarot", "Rút bài Tarot", Sparkles)}
        </Chapter>
      </ol>

      {/* Ket chuyen: hen sang mai -> chuyen doi 0d (ban tin mien phi + ung ho tu nguyen), khong hua gi them */}
      <div className="tide-reveal mt-2 rounded-[var(--glass-radius-lg)] border border-white/10 bg-black/45 p-4" data-testid="story-final">
        <p className="font-mono text-xs uppercase tracking-[0.22em] text-stone-400">Hẹn sáng mai</p>
        <h3 className="mt-1 font-heading text-xl font-semibold text-stone-50">7:00, một quẻ mới</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-stone-300">
          Quẻ sáng đổi mỗi ngày, có thể bật nhắc lúc 7:00. Muốn giá vàng SJC, tỷ giá USD và lãi suất gọn trong một tin Telegram lúc 07:30 thì nhận Bản tin sáng – tối đa 1 tin/ngày, gõ /huy là ngừng.
        </p>
        <div className="mt-4 flex flex-col gap-2 min-[400px]:flex-row min-[400px]:flex-wrap">
          <Link href="/nhan-tin" prefetch={false} data-testid="story-cta-bantin" className={buttonClass({ variant: "primary", className: "justify-center" })}>
            <Send className="size-4" aria-hidden="true" /> Nhận Bản tin sáng
          </Link>
          <Link href="/quyen-gop" prefetch={false} data-store-hide="" data-testid="story-cta-ungho" className={buttonClass({ variant: "secondary", className: "justify-center" })}>
            <HeartHandshake className="size-4" aria-hidden="true" /> Ủng hộ tuỳ tâm
          </Link>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-stone-400" data-store-hide="">Mọi tiện ích vẫn miễn phí; ủng hộ là tự nguyện, không mở khoá tính năng nào.</p>
      </div>
    </section>
  );
}
