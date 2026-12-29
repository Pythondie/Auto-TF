"use client";

// Trang chu (Sanh) - nhip "trang ca nhan dien anh" den / trang: loader mo dau -> hero chu khong lo -> dai marquee ->
// 01 Loi sam (chu sang dan theo cuon + so lieu that) -> 02 Bo tien ich (luoi 2x2 + moi ung dung) -> 03 Mot ngay
// (chuong ghim, hinh bien dang) -> 04 Dung ngay (the xep chong) -> 05 Bat dau (CTA cuoi + chan trang).
// Vat the trung tam: Nguyet thuc (ban sac mat trang cua Sanh, don sac) co dinh sau noi dung, doi vi tri / co / do sang
// theo tung chuong. Dieu huong chinh: Menu toan man hinh (HomeHeader); khong co Dock - cua so dang mo nam o nut Cua so goc phai duoi.
// Moi chu, hinh, ma deu tu viet; moi lien ket la tien ich that (deep link /?app=... giu dinh dang cu).
//
// An toan: noi dung render tu server, hien day du khi tat JS / JS loi / giam chuyen dong (home.css chi an khi
// html[data-fx="on"] do useHomeFx dat). Loader tu ket thuc bang CSS, khong nhan chuot. Khong inline style (CSP).
import { useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDownRight, ArrowUpRight, Check, Gamepad2 } from "lucide-react";
import { BETA_NOTE, REFERENCE_NOTE } from "../_ui/site-notes";
import { APPS } from "../_apps/registry";
import { useDesktop } from "./DesktopContext";
import { useDealsHidden } from "../_lib/deals";
import { useStoreMode } from "../_lib/channel";
import { isStoreHiddenApp } from "@/lib/store-channel";
import AppLink from "./AppLink";
import HomeStory, { StoryFinal } from "./HomeStory";
import { useDailyQuote } from "./DailyQuote";
import HomeHeader from "./home/HomeHeader";
import useHomeFx from "./home/useHomeFx";
import { Backdrop, Eclipse, Loader, Words } from "./home/Stage";
import { CountUp, Cursor, LiveTime } from "./home/Extras";
import { CTAS, FOOTER, GROUPS, GUIDE_LINKS, MARQUEE, TICKER, TOP } from "./home/content";

const SEEN_COOKIE = "sanh_seen";
const storeAttr = (it) => (it.store === false ? { "data-store-hide": "" } : {});

function Kicker({ n, children }) {
  return (
    <p className="h-kicker"><span>{n}</span><span aria-hidden="true" className="h-kicker__rule" />{children}</p>
  );
}

/** Hero toan man hinh: nhan mono 4 goc, ten khong lo (hien tung dong), dong chu chay, 3 nut. Render tu server. */
function Hero({ onOpen, onPrefetch }) {
  return (
    <section id="dau-trang" data-ec="hero" data-hero="" aria-labelledby="hero-h" data-testid="home-hero" className="h-hero">
      <div className="h-hero__top h-mono">
        <span className="h-fade"><span data-store-hide="">Sảnh tiện ích · Trọng Đại</span><span data-store-only="">Diejj134 · Tiện ích</span></span>
        <span className="h-fade text-right">Nghệ An · GMT+7<span className="hidden sm:inline"> · <LiveTime /></span></span>
      </div>

      <div className="h-hero__body">
        <p className="h-tick h-mono h-fade" aria-hidden="true">
          <span className="h-tick__dot" />
          <span className="h-tick__win"><span className="h-tick__list">{[...TICKER, TICKER[0]].map((t, i) => <span key={i}>{t}</span>)}</span></span>
        </p>
        <h1 id="hero-h" className="h-title">
          {/* Ban cua hang (app Diejj134): ten rieng (lib/store-channel.js) */}
          <span data-store-hide=""><span className="h-line"><span>Trọng</span></span><span className="h-line"><span>Đại</span></span></span>
          <span data-store-only=""><span className="h-line"><span>Diejj</span></span><span className="h-line"><span>134</span></span></span>
          <span className="sr-only"> · Website mọi tiện ích trong một trang</span>
        </h1>
        <div className="h-hero__row">
          <p className="h-hero__desc h-fade">
            <span data-store-hide="">Mọi tiện ích cần dùng mỗi ngày trong một trang: xem ngày, giá vàng, AI viết, ghi chú, rạp phim và quẻ sáng.</span>
            <span data-store-only="">Tiện ích hằng ngày trong một ứng dụng: giá vàng, tỷ giá, lãi suất, ngày tốt, Tarot, ghi chú và quẻ sáng.</span>
          </p>
          <div className="h-hero__ctas h-fade">
            {CTAS.map((c) => (
              <AppLink key={c.label} q={c} onOpen={onOpen} onPrefetch={onPrefetch} testId={`home-cta-${c.tab || c.app}`}
                className={c.primary ? "h-btn h-btn--solid" : "h-btn h-btn--ghost"}>
                {c.label} {c.primary ? <ArrowDownRight className="size-4" aria-hidden="true" /> : null}
              </AppLink>
            ))}
          </div>
        </div>
      </div>

      <a href="#loi-sam" className="h-scroll h-mono h-fade" aria-label="Cuộn xuống chương đầu">
        <span>Cuộn</span><span aria-hidden="true" className="h-scroll__line"><span /></span>
      </a>
    </section>
  );
}

/** Dai chu chay lon 2 hang nguoc chieu (nghieng nhe). Trang tri: noi dung da co o menu / the. */
function Marquee() {
  const row = (items, k) => [0, 1, 2, 3].flatMap((r) => items.map((t, i) => (
    <span key={`${k}-${r}-${i}`} className="h-mq__item">{t}<span className="h-mq__sep">✦</span></span>
  )));
  return (
    <section aria-hidden="true" data-marquee="" className="h-mq">
      <div className="h-mq__band">
        <div className="h-mq__row h-mq__row--a"><div className="h-mq__track">{row(MARQUEE[0], "a")}</div></div>
        <div className="h-mq__row h-mq__row--b"><div className="h-mq__track">{row(MARQUEE[1], "b")}</div></div>
      </div>
    </section>
  );
}

const WHY = [
  { title: "Miễn phí, không cần cài đặt", text: "Mở trình duyệt là dùng được trên điện thoại lẫn máy tính. Mọi tiện ích đều miễn phí." },
  { title: "Không bắt buộc tài khoản", text: "Ghi chú, việc cần làm và nhật ký quẻ lưu ngay trên máy bạn." },
  { title: "Số liệu ghi rõ nguồn", text: "Giá vàng, tỷ giá luôn kèm nguồn và giờ cập nhật; khi nguồn lỗi, trang báo rõ thay vì tự đưa ra con số." },
];

/** Loi sam hom nay: chu lon sang dan tung tu theo cuon (scrub) - testid giu cho kiem tra deploy (daily-quote-text). */
function Quote({ initialQuote }) {
  const data = useDailyQuote(initialQuote);
  const ref = useRef(null);
  // Chi so tu cho hieu ung scrub (quote tai tu client -> dat lai khi doi) - qua CSSOM
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const words = el.querySelectorAll(".rv-w");
    el.style.setProperty("--n", String(words.length || 1));
    words.forEach((w, i) => w.style.setProperty("--i", String(i)));
  }, [data]);
  return (
    <figure data-testid="daily-quote" data-store-hide="" className="h-quote">
      {data ? (
        <>
          <blockquote ref={ref} data-scrub="" data-testid="daily-quote-text" className="h-quote__text">
            <span aria-hidden="true" className="h-quote__mark">“</span><Words text={data.quote} />
          </blockquote>
          <figcaption className="h-mono mt-6 flex items-center gap-3 text-white/60">
            <span aria-hidden="true" className="h-px w-10 bg-white/40" />
            <span data-testid="daily-quote-author">{data.author}</span>
          </figcaption>
        </>
      ) : (
        <span role="status" className="block space-y-3">
          <span className="sr-only">Đang tải lời sấm hôm nay…</span>
          <span className="block h-10 w-11/12 animate-pulse rounded bg-white/10 motion-reduce:animate-none" />
          <span className="block h-10 w-8/12 animate-pulse rounded bg-white/10 motion-reduce:animate-none" />
        </span>
      )}
    </figure>
  );
}

function Intro({ initialQuote, story, appCount }) {
  const stats = [
    { v: appCount, label: "ứng dụng mở ngay trên Sảnh" },
    { v: 78, label: "lá Tarot Rider–Waite có giải nghĩa" },
    ...(story?.spreads ? [{ v: story.spreads, label: "kiểu trải bài, từ 1 lá tới Celtic Cross" }] : []),
    { v: 0, unit: "đ", label: "phí sử dụng – mọi tiện ích miễn phí" },
  ];
  return (
    <section id="loi-sam" data-ec="intro" aria-labelledby="intro-h" className="h-sec">
      <div className="h-wrap">
        <Kicker n="01">Lời sấm hôm nay</Kicker>
        <h2 id="intro-h" data-rv="words" className="h-h2 mt-6 max-w-5xl"><Words text="Một trang, đủ việc của một ngày" /></h2>
        <div className="mt-10 md:mt-14">
          <Quote initialQuote={initialQuote} />
          <p data-store-only="" className="h-lead">Mở cửa sổ, xem xong, đóng lại. Không cài, không bắt buộc tài khoản.</p>
        </div>

        <ul className="mt-14 grid grid-cols-2 gap-3 md:mt-20 md:grid-cols-4 md:gap-4">
          {stats.map((s, i) => (
            <li key={s.label} data-rv="" className={`h-glass h-stat h-d${i}`}>
              <span className="h-stat__v"><CountUp value={s.v} />{s.unit || ""}</span>
              <span className="h-stat__l">{s.label}</span>
            </li>
          ))}
        </ul>

        <ul data-testid="home-why" aria-label="Vì sao nên dùng?" className="mt-12 grid gap-6 border-t border-white/15 pt-8 md:grid-cols-3 md:gap-10">
          {WHY.map((w, i) => (
            <li key={w.title} data-rv="" className={`flex gap-3 h-d${i}`}>
              <Check className="mt-1 size-4 shrink-0 text-white" aria-hidden="true" />
              <span>
                <span className="block font-semibold text-white">{w.title}</span>
                <span className="mt-1 block text-sm leading-relaxed text-white/65">{w.text}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function DesktopIcon({ label, icon: Icon, onClick, onPrefetch, testId }) {
  return (
    <button type="button" onClick={onClick} onPointerEnter={onPrefetch} onFocus={onPrefetch} data-testid={testId}
      className="h-app group">
      <span className="h-app__tile"><Icon className="size-6" strokeWidth={1.4} aria-hidden="true" /></span>
      <span className="h-app__label">{label}</span>
    </button>
  );
}

/** 02 Bo tien ich: 4 nhom (the kinh 2x2, so mono + nhan vien) + moi ung dung (icon) + trang huong dan. */
function Groups({ onOpen, onPrefetch, icons }) {
  const pill = "h-tag";
  return (
    <section id="bo-tien-ich" data-ec="groups" aria-labelledby="groups-h" className="h-sec">
      <div className="h-wrap">
        <Kicker n="02">Bộ tiện ích</Kicker>
        <h2 id="groups-h" data-rv="words" className="h-h2 mt-6 max-w-4xl"><Words text="Bốn ngăn kéo, mở là dùng" /></h2>
        <ul className="mt-10 grid gap-4 md:mt-14 md:grid-cols-2">
          {GROUPS.map((g, i) => (
            <li key={g.title} data-rv="" className={`h-glass h-group h-d${i % 2}`} {...storeAttr(g)}>
              <div className="flex items-start justify-between gap-4">
                <span className="h-mono text-white/60">{String(i + 1).padStart(2, "0")}</span>
                <span aria-hidden="true" className="h-group__dot" />
              </div>
              <h3 className="h-group__title">{g.title}</h3>
              <p className="mt-2 text-sm text-white/65">{g.text}</p>
              <ul className="mt-5 flex flex-wrap gap-2">
                {g.items.map((it) => (
                  <li key={it.label} {...storeAttr(it)}>
                    {it.href ? (
                      <Link href={it.href} prefetch={false} className={pill}>{it.label}</Link>
                    ) : (
                      <AppLink q={it} onOpen={onOpen} onPrefetch={onPrefetch} className={pill}>{it.label}</AppLink>
                    )}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>

        <div className="mt-14 grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-12">
          <div data-rv="">
            <h3 className="h-mono text-white/60">Mọi ứng dụng</h3>
            <p className="mt-2 text-sm leading-relaxed text-white/65">Mỗi ứng dụng mở thành một cửa sổ ngay trên Sảnh – thu gọn khi chưa cần, mở lại từ nút Cửa sổ ở góc dưới. Bấm <kbd className="rounded border border-white/25 px-1 font-mono text-xs">Ctrl K</kbd> để tìm nhanh.</p>
            <nav aria-label="Hướng dẫn tiện ích" className="mt-4 flex flex-wrap items-center gap-x-1 text-sm text-white/60">
              <span className="pr-1">Hướng dẫn:</span>
              {GUIDE_LINKS.map((l) => (
                <Link key={l.href} href={l.href} prefetch={false} className="h-link">{l.label}</Link>
              ))}
            </nav>
          </div>
          <nav aria-label="Ứng dụng" data-testid="desktop-icons" data-rv="" className="grid grid-cols-3 gap-2 min-[420px]:grid-cols-4 sm:grid-cols-5 lg:grid-cols-6">
            {icons.map((it) => (
              <DesktopIcon key={it.id} label={it.label} icon={it.icon} onClick={it.onClick} onPrefetch={it.onPrefetch} testId={`desktop-icon-${it.id}`} />
            ))}
          </nav>
        </div>
      </div>
    </section>
  );
}

function Art({ kind }) {
  if (kind === "gold") {
    return (
      <span aria-hidden="true" className="h-art-gold">
        {[0, 1, 2, 3, 4, 5].map((i) => <span key={i} />)}
      </span>
    );
  }
  if (kind === "day") {
    return (
      <span aria-hidden="true" className="h-art-day">
        {Array.from({ length: 28 }, (_, i) => <span key={i} className={i === 17 ? "is-on" : ""} />)}
      </span>
    );
  }
  if (kind === "deck") {
    return (
      <span aria-hidden="true" className="h-art-deck">
        {[0, 1, 2, 3, 4].map((i) => <span key={i} />)}
      </span>
    );
  }
  return (
    <span aria-hidden="true" className="h-art-card">
      <span><span className="h-art-card__sun" /></span>
    </span>
  );
}

/** 04 Dung ngay: 4 tien ich chinh = the lon xep chong (sticky), the truoc lun + toi khi the sau phu len. */
function Stack({ onOpen, onPrefetch }) {
  return (
    <section id="tien-ich" data-ec="stack" aria-labelledby="quick-h" data-testid="home-quick" className="h-sec">
      <div className="h-wrap">
        <Kicker n="04">Dùng ngay</Kicker>
        <h2 id="quick-h" data-rv="words" className="h-h2 mt-6 max-w-4xl"><Words text="Tiện ích chính" /></h2>
        <ol className="h-stack mt-10 md:mt-14">
          {TOP.map((q, i) => (
            <li key={q.label} data-card="" data-si={i} className="h-stack__item">
              <article className="h-card">
                <div className="h-card__body">
                  <p className="h-mono flex flex-wrap items-center gap-x-3 gap-y-1 text-white/65">
                    <span className="whitespace-nowrap text-white">{String(i + 1).padStart(2, "0")} / {String(TOP.length).padStart(2, "0")}</span>
                    <span aria-hidden="true" className="hidden h-px w-8 bg-white/30 sm:block" />
                    {q.kicker}
                  </p>
                  <h3 className="h-card__title">{q.label}</h3>
                  <p className="mt-3 max-w-md text-sm leading-relaxed text-white/70 md:text-base">{q.note}</p>
                  <ul className="mt-4 flex flex-wrap gap-2" aria-label="Có gì">
                    {q.tags.map((t) => <li key={t} className="h-tag h-tag--static">{t}</li>)}
                  </ul>
                  <AppLink q={q} onOpen={onOpen} onPrefetch={onPrefetch} testId={`home-quick-${q.tab || q.app}`} className="h-btn h-btn--solid mt-6 self-start">
                    {q.cta} <ArrowUpRight className="size-4" aria-hidden="true" />
                  </AppLink>
                </div>
                <div className="h-card__art"><Art kind={q.art} /></div>
              </article>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** 05 Bat dau: tieu de khong lo + lien ket lon dac / vien + ban tin sang + chan trang. */
function Final({ onOpen, onPrefetch }) {
  return (
    <section id="bat-dau" data-ec="final" aria-labelledby="final-h" className="h-sec h-final">
      <div className="h-wrap">
        <Kicker n="05">Bắt đầu</Kicker>
        <h2 id="final-h" data-rv="words" className="h-final__h"><Words text="Mở Sảnh," /><br /><Words text="bắt đầu ngày." /></h2>
        <div className="mt-8 flex flex-col gap-1 md:mt-12">
          <AppLink q={{ app: "huyenhoc", tab: "quesang" }} onOpen={onOpen} onPrefetch={onPrefetch} testId="home-final-quesang" className="h-big group">
            <span>Quẻ sáng</span><ArrowUpRight className="h-big__arrow" aria-hidden="true" />
          </AppLink>
          <AppLink q={{ app: "tienich", tab: "vang" }} onOpen={onOpen} onPrefetch={onPrefetch} testId="home-final-vang" className="h-big h-big--outline group">
            <span>Giá vàng</span><ArrowUpRight className="h-big__arrow" aria-hidden="true" />
          </AppLink>
        </div>
        <div className="mt-14 md:mt-20">
          <StoryFinal />
        </div>

        <footer className="h-foot">
          <nav aria-label="Thông tin" className="flex flex-wrap gap-x-1">
            {FOOTER.map((l) => (
              <Link key={l.href} href={l.href} prefetch={false} className="h-link">{l.label}</Link>
            ))}
          </nav>
          <p className="mt-2 px-2 text-xs leading-relaxed text-white/60">{BETA_NOTE} {REFERENCE_NOTE}</p>
          <div className="h-mono mt-6 flex flex-wrap items-center justify-between gap-3 px-2 text-white/60">
            <span><span data-store-hide="">© Trọng Đại</span><span data-store-only="">© Diejj134</span> · <LiveTime /></span>
            <a href="#dau-trang" className="h-link">Lên đầu trang ↑</a>
          </div>
        </footer>
      </div>
    </section>
  );
}

export default function HomeScreen({ initialQuote = null, dealsMeta = null, story = null, loader = false }) {
  const { openApp, prefetchApp, openPalette } = useDesktop();
  const router = useRouter();
  const dealsHidden = useDealsHidden(dealsMeta);
  const store = useStoreMode();
  const ref = useRef(null);
  useHomeFx(ref);

  // Loader chi o lan dau trong 30 phut (server doc cookie nay)
  useEffect(() => {
    document.cookie = `${SEEN_COOKIE}=1; Max-Age=1800; Path=/; SameSite=Lax`;
  }, []);

  const apps = APPS.filter((a) => !(a.id === "deals" && dealsHidden) && !(store && isStoreHiddenApp(a.id)));
  const icons = [
    ...apps.map((a) => ({ id: a.id, label: a.title, icon: a.icon, onClick: () => openApp(a.id), onPrefetch: () => prefetchApp?.(a.id) })),
    ...(store ? [] : [{ id: "arcade", label: "Trạm Game", icon: Gamepad2, onClick: () => router.push("/arcade"), onPrefetch: () => router.prefetch("/arcade") }]),
  ];

  const open = (q) => openApp(q.app, q.tab ? { tab: q.tab } : undefined);
  const prefetch = (id) => prefetchApp?.(id);

  return (
    <main ref={ref} id="noi-dung" tabIndex={-1} data-home-root="" {...(loader ? { "data-loader": "" } : {})}
      className="home outline-none pb-[calc(var(--dock-safe)+1rem)]">
      <Backdrop />
      <Eclipse />
      {loader && <Loader />}
      <HomeHeader onOpen={open} onPrefetch={prefetch} onPalette={openPalette} />
      <Cursor />
      <span aria-hidden="true" className="h-prog"><span /></span>

      <Hero onOpen={open} onPrefetch={prefetch} />
      <Marquee />
      <Intro initialQuote={initialQuote} story={story} appCount={icons.length} />
      <Groups onOpen={open} onPrefetch={prefetch} icons={icons} />
      <HomeStory story={story} onOpen={open} onPrefetch={prefetch} />
      <Stack onOpen={open} onPrefetch={prefetch} />
      <Final onOpen={open} onPrefetch={prefetch} />
    </main>
  );
}
