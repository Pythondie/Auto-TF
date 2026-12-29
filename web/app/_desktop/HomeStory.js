"use client";

// Chuong 03 "Một ngày trên Sảnh" - ke chuyen bang cuon trang theo DONG HO (ban sac cua Sanh): moi khung gio mot viec
// that cua site: 07:00 Que sang -> 09:30 Gia vang -> 14:00 AI Viet -> 20:00 Ngay tot -> 22:30 Tarot, ket bang "hen sang
// mai" (Ban tin sang / Ung ho - StoryFinal o chuong cuoi). So lieu hom nay lay tu server (lib/home-story), khong ghi
// cung gia vang / ty gia.
//
// Chuyen dong (app/home.css + home/useHomeFx): khi html[data-fx="on"] chuong cao 5 man hinh, san khau GHIM (sticky)
// - moi khung gio chiem 1 man hinh, buoc dang o hien ro, buoc khac mo + nhoe; hinh vien lon BIEN DANG theo cuon (tron ->
// luc giac -> to giay -> to lich -> trang khuyet, lib/home-shapes). Thieu cong (tat JS, JS loi, giam chuyen dong, may
// yeu, bam "Dừng hiệu ứng") -> 5 buoc xep doc binh thuong, moi buoc kem hinh nho tinh, doc + bam du het.
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import AppLink from "./AppLink";
import { pathOf, shapePoints } from "@/lib/home-shapes";

const N = 5;
const SOLID = "h-btn h-btn--solid";
const GHOST = "h-btn h-btn--ghost";

function Step({ id, n, time, label, title, shape, store = true, children }) {
  return (
    <li data-step-i={n} data-testid={`story-ch-${id}`} className={`h-step${n === 0 ? " is-active" : ""}`}
      {...(store ? {} : { "data-store-hide": "" })}>
      <svg aria-hidden="true" viewBox="-110 -110 220 220" className="h-step__shape">
        <path d={pathOf(shapePoints(shape, 48))} />
      </svg>
      <p className="h-mono flex flex-wrap items-center gap-x-3 gap-y-1 text-white/60">
        <span className="text-white">{String(n + 1).padStart(2, "0")} / {String(N).padStart(2, "0")}</span>
        <span aria-hidden="true" className="h-px w-8 bg-white/30" />
        <span><time>{time}</time> · {label}</span>
      </p>
      <h3 className="h-step__title">{title}</h3>
      {children}
    </li>
  );
}

/** @param {{ story: ReturnType<typeof import("@/lib/home-story").homeStory> | null, onOpen: Function, onPrefetch: Function }} props */
export default function HomeStory({ story, onOpen, onPrefetch }) {
  const s = story;
  const open = (q, id, text) => (
    <AppLink q={q} onOpen={onOpen} onPrefetch={onPrefetch} testId={`story-cta-${id}`} className={`${GHOST} h-step__cta`}>
      {text} <ArrowUpRight className="size-4" aria-hidden="true" />
    </AppLink>
  );
  const first = pathOf(shapePoints("circle", 96));

  return (
    <section id="mot-ngay" data-ec="day" data-pin="" data-step="0" aria-labelledby="story-h" data-testid="home-story" className="h-day">
      <div className="h-day__stage">
        <header className="h-day__head">
          <p className="h-kicker"><span>03</span><span aria-hidden="true" className="h-kicker__rule" />Từ 7 giờ sáng tới lúc tắt đèn</p>
          <h2 id="story-h" className="h-day__h">Một ngày trên Sảnh</h2>
          <p className="h-day__lead">
            Mỗi khung giờ có một việc quen thuộc, và một cửa sổ đã sẵn trên Sảnh cho việc đó. Cuộn xuống để đi hết một ngày.
          </p>
        </header>

        {/* Hinh vien lon bien dang theo cuon (chi hien khi ghim) - trang tri */}
        <div aria-hidden="true" className="h-day__morph">
          <svg viewBox="-130 -130 260 260" className="h-morph">
            <circle r="122" className="h-morph__ring" />
            <path data-shape="" d={first} className="h-morph__echo" />
            <path data-shape="" d={first} className="h-morph__fill" />
          </svg>
          <span className="h-day__clock">
            {["07", "09", "14", "20", "22"].map((h, i) => <span key={h} data-hour={i}>{h}</span>)}
          </span>
        </div>

        <ol className="h-day__steps">
          <Step id="quesang" n={0} time="07:00" label="Quẻ sáng" shape="circle" title="Mở mắt, rút một lá">
            <p className="h-step__text">
              Một lá Tarot cho buổi sáng, kèm tóm tắt ngày tốt – xấu và giờ hoàng đạo. Đọc xong trước khi uống hết cốc cà phê.
            </p>
            {s && (
              <div className="h-art flex items-center gap-3 p-3">
                {/* Anh la bai Rider-Waite-Smith 1909 (public domain, co san trong public/tarot) - kich thuoc co dinh -> khong CLS, lazy */}
                <span className="h-[75px] w-11 shrink-0 overflow-hidden rounded-md border border-white/30 bg-black">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.card.img} alt={`Lá ${s.card.name}`} width={44} height={75} loading="lazy" decoding="async"
                    className={`h-full w-full object-cover grayscale ${s.card.reversed ? "rotate-180" : ""}`} />
                </span>
                <span className="min-w-0 text-sm">
                  <span className="block text-xs text-white/70">Quẻ chung hôm nay · {s.date}</span>
                  <span className="block font-medium text-white">{s.card.name}{s.card.reversed ? " (ngược)" : ""} <span className="text-xs italic text-white/65">{s.card.en}</span></span>
                  <span className="block text-xs text-white/70">{s.card.keywords.join(" · ")}</span>
                </span>
              </div>
            )}
            {open({ app: "huyenhoc", tab: "quesang" }, "quesang", "Xem Quẻ sáng hôm nay")}
          </Step>

          <Step id="vang" n={1} time="09:30" label="Giá vàng" shape="hexagon" title="Trước khi ra tiệm vàng">
            <p className="h-step__text">
              Giá mua – bán, chênh lệch so với vàng thế giới, và ô tính nhanh tiền vàng. Nguồn chưa trả dữ liệu thì trang nói rõ, không tự điền số.
            </p>
            <dl className="h-art divide-y divide-dashed divide-white/15 px-3 text-sm">
              {[["Vàng miếng SJC", "mua · bán"], ["Bảng giá theo nơi bán", "đồng / lượng"], ["Vàng thế giới", "quy đổi / lượng"]].map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between gap-3 py-2">
                  <dt className="text-white/85">{k}</dt>
                  <dd className="font-mono text-xs text-white/70">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap gap-x-2">
              {open({ app: "tienich", tab: "vang" }, "vang", "Xem giá vàng")}
              <Link href="/canh-bao" prefetch={false} data-store-hide="" data-testid="story-cta-canhbao" className="h-btn h-btn--text h-step__cta">Đặt cảnh báo giá</Link>
            </div>
          </Step>

          <Step id="aiwrite" n={2} time="14:00" label="AI Viết" shape="page" title="Caption cho đơn chiều nay" store={false}>
            <p className="h-step__text">
              Gõ yêu cầu bằng tiếng Việt, nhận 3 phương án caption, bản tóm tắt, bản dịch hoặc câu viết lại.{s?.writeFree ? ` Khách dùng miễn phí ${s.writeFree} lượt mỗi ngày.` : ""}
            </p>
            <figure className="h-art p-3">
              <figcaption className="text-xs text-white/70">Ví dụ yêu cầu</figcaption>
              <blockquote className="mt-1 font-mono text-sm leading-relaxed text-white">“Viết caption bán bánh tráng trộn, giọng vui, có lời mời đặt hàng”</blockquote>
            </figure>
            {open({ app: "aiwrite" }, "aiwrite", "Mở AI Viết")}
          </Step>

          <Step id="ngaytot" n={3} time="20:00" label="Ngày tốt" shape="square" title="Cuối tuần chuyển nhà có hợp?">
            <p className="h-step__text">
              Chọn việc – cưới hỏi, khai trương, chuyển nhà… – để lọc ngày đẹp trong 30 ngày tới 4 tháng tới, có xét tuổi xung. Theo lịch vạn sự dân gian, để tham khảo.
            </p>
            {s && (
              <div className="h-art flex gap-3 p-3">
                <span className="flex w-16 shrink-0 flex-col items-center justify-center rounded-md border border-white/25 py-1.5 text-center">
                  <span className="text-[10px] uppercase tracking-wider text-white/70">Hôm nay</span>
                  <span className="font-mono text-lg tabular-nums text-white">{s.date}</span>
                </span>
                <span className="min-w-0 text-sm leading-snug">
                  <span className="block text-white">{s.weekday} · ngày {s.day.canChi} (âm {s.day.lunar})</span>
                  <span className="block text-xs text-white/75">{s.day.good ? "Hoàng đạo" : "Hắc đạo"} {s.day.than} · {s.day.level}</span>
                  <span className="block text-xs text-white/70">Giờ tốt: {s.day.hours.join(", ")}…</span>
                </span>
              </div>
            )}
            {open({ app: "huyenhoc", tab: "ngaytot" }, "ngaytot", "Chọn ngày tốt")}
          </Step>

          <Step id="tarot" n={4} time="22:30" label="Bói bài Tarot" shape="crescent" title="Một câu hỏi trước khi ngủ">
            <p className="h-step__text">
              Bộ 78 lá Rider–Waite{s?.spreads ? `, ${s.spreads} kiểu trải từ 1 lá tới Celtic Cross` : ""}, nghĩa xuôi – ngược của từng lá. Để suy ngẫm, không phải lời tiên tri.
            </p>
            {open({ app: "huyenhoc", tab: "tarot" }, "tarot", "Rút bài Tarot")}
          </Step>
        </ol>

        <div aria-hidden="true" className="h-day__foot">
          <span className="h-mono inline-flex items-center gap-2 text-white/60">Cuộn để đi hết một ngày <ArrowDownRight className="size-3.5" /></span>
          <span className="h-day__bar"><span /></span>
        </div>
      </div>
    </section>
  );
}

/** Ket chuyen: hen sang mai -> chuyen doi 0d (ban tin mien phi + ung ho tu nguyen), khong hua gi them. Chi 1 nut dac. */
export function StoryFinal() {
  return (
    <div data-rv="" className="h-news" data-testid="story-final">
      <p className="h-mono text-white/60">Hẹn sáng mai</p>
      <h3 className="mt-2 font-wide text-2xl font-extrabold uppercase tracking-[-0.02em] text-white md:text-3xl">7:00, một quẻ mới</h3>
      <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/75 md:text-base">
        Quẻ sáng đổi mỗi ngày, có thể bật nhắc lúc 7:00. Muốn giá vàng SJC, tỷ giá USD và lãi suất gọn trong một tin Telegram lúc 07:30 thì nhận Bản tin sáng – tối đa 1 tin/ngày, gõ /huy là ngừng.
      </p>
      <div className="mt-5 flex flex-col gap-2 min-[400px]:flex-row min-[400px]:flex-wrap">
        <Link href="/nhan-tin" prefetch={false} data-testid="story-cta-bantin" className={SOLID}>
          Nhận Bản tin sáng <ArrowDownRight className="size-4" aria-hidden="true" />
        </Link>
        <Link href="/quyen-gop" prefetch={false} data-store-hide="" data-testid="story-cta-ungho" className={GHOST}>
          Ủng hộ tuỳ tâm
        </Link>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-white/70" data-store-hide="">Mọi tiện ích vẫn miễn phí; ủng hộ là tự nguyện, không mở khoá tính năng nào.</p>
    </div>
  );
}
