// Trang Gioi thieu - server component tinh (khong JS rieng). Xem truoc theme bang data-theme tren tung the
// (mau / glow / bo goc / nen cua tung theme; font KE THUA trang hien tai -> khong tai them ~250KB font cua 3 theme kia)
// (khong style inline -> hop CSP nonce). Noi dung tieng Viet, giu tinh than "Loi sam" / Hau Tuoc Tro Tan.
import Link from "next/link";
import {
  Activity, ArrowRight, BadgeCheck, BookHeart, Bot, Calculator, CalendarDays, Clapperboard, CloudMoon, Coins, Command, Database,
  Flame, Gamepad2, HeartHandshake, Keyboard, LayoutGrid, MoonStar, NotebookPen, Palette, PenLine, ShieldCheck, Smartphone,
  Sparkles, Timer,
} from "lucide-react";
import { CinemaShell } from "../cinema/_ui/ui";
import { buttonClass } from "../_ui/Button";
import { THEMES } from "@/lib/themes";
import { SITE_NAME, SITE_URL, pageMeta } from "@/lib/seo";
import { serviceFacts } from "@/lib/legal";
import JsonLd from "../_components/JsonLd";

export const metadata = pageMeta({
  title: "Giới thiệu – mọi tiện ích trong một trang web",
  description: "Website của Trọng Đại là trang web đa tiện ích: Tử vi, Tarot, Kinh Dịch, xem ngày tốt, hợp tuổi, giải mộng, AI viết caption / tóm tắt / dịch, ghi chú & việc cần làm, Pomodoro, giá vàng, tỷ giá, đổi đơn vị, rạp phim, trạm game và điện thoại Android trên mây. Miễn phí, không cần cài đặt.",
  path: "/gioi-thieu",
});

// Nhom tinh nang: { id, title, icon, apps: [{ icon, name, tint, text, href }] } - href mo thang ung dung (Desktop doc ?app=)
const GROUPS = [
  {
    id: "huyen-hoc", title: "Huyền học", icon: MoonStar,
    apps: [
      { icon: MoonStar, name: "Tử vi · Tarot · Kinh Dịch", tint: "text-violet-300", href: "/?app=huyenhoc", text: "Lịch âm, mệnh, vận trình hôm nay, Tarot Rider–Waite 78 lá nhiều kiểu trải, gieo quẻ Kinh Dịch 64 quẻ, AI luận giải." },
      { icon: CalendarDays, name: "Ngày tốt · Lịch vạn sự", tint: "text-amber-200", href: "/?app=huyenhoc&tab=ngaytot", text: "Hoàng đạo, giờ tốt, tuổi xung; tìm ngày cưới hỏi, khai trương, động thổ, xuất hành theo tuổi bạn." },
      { icon: HeartHandshake, name: "Hợp tuổi", tint: "text-rose-300", href: "/?app=huyenhoc&tab=hoptuoi", text: "Chấm điểm riêng cho đôi lứa, bạn bè, đối tác làm ăn; xem năm cưới Kim Lâu, Tam Tai." },
      { icon: CloudMoon, name: "Giải mộng", tint: "text-sky-300", href: "/?app=huyenhoc&tab=giaimong", text: "Từ điển giấc mơ và AI giải theo dân gian lẫn tâm lý học." },
      { icon: BookHeart, name: "Nhật ký · Quẻ sáng", tint: "text-stone-200", href: "/?app=huyenhoc&tab=quesang", text: "Lưu mọi lần xem, nhận quẻ sáng 7:00 mỗi ngày qua thông báo." },
    ],
  },
  {
    id: "ai-nang-suat", title: "AI & năng suất", icon: PenLine,
    apps: [
      { icon: PenLine, name: "AI Viết", tint: "text-violet-200", href: "/?app=aiwrite", text: "Viết caption Facebook / TikTok / Instagram, tóm tắt văn bản dài, dịch 11 ngôn ngữ, viết lại cho hay hơn." },
      { icon: Bot, name: "Chat AI", tint: "text-violet-300", href: "/?app=chatai", text: "Hỏi đáp nhiều lượt với AI miễn phí, chọn model AI mình thích; cuộc trò chuyện chỉ lưu trên máy bạn." },
      { icon: NotebookPen, name: "Ghi chú & Việc cần làm", tint: "text-stone-200", href: "/?app=notes", text: "Ghi chú ghim, việc cần làm có hạn và mức ưu tiên, tạo việc từ ghi chú." },
      { icon: Timer, name: "Pomodoro", tint: "text-orange-300", href: "/?app=pomodoro", text: "Chế độ học 25/5 dùng chung danh sách việc, âm nền mưa / sóng, thống kê 7 ngày." },
      { icon: Calculator, name: "Máy tính", tint: "text-accent-300", href: "/?app=calculator", text: "Biểu thức, đổi hệ DEC / HEX / BIN, lịch sử phép tính." },
    ],
  },
  {
    id: "tien-ich", title: "Tiện ích hằng ngày", icon: Coins,
    apps: [
      { icon: Coins, name: "Giá vàng · Tỷ giá · Đổi đơn vị", tint: "text-amber-200", href: "/?app=tienich", text: "Giá SJC, PNJ, vàng thế giới; tỷ giá 18 ngoại tệ; đổi độ dài, khối lượng, lượng / chỉ, sào / mẫu, nhiệt độ…" },
      { icon: Database, name: "Kho dữ liệu", tint: "text-emerald-300", href: "/?app=vault", text: "Phim, bookmark, ghi chú: nhập / xuất JSON, đồng bộ Cloud khi tài khoản được duyệt." },
      { icon: Activity, name: "Hệ thống", tint: "text-sky-300", href: "/?app=system", text: "Bộ nhớ, ngoại tuyến, cài như ứng dụng, đổi giao diện." },
    ],
  },
  {
    id: "giai-tri", title: "Giải trí", icon: Clapperboard,
    apps: [
      { icon: Clapperboard, name: "Rạp phim", tint: "text-rose-300", href: "/?app=cinema", text: "Dán link là xem, thư viện phim, phòng xem chung." },
      { icon: Gamepad2, name: "Trạm Game", tint: "text-accent-300", href: "/arcade", text: "Máy chơi game cổ điển NES / SNES / GBA ngay trên trình duyệt." },
      { icon: Smartphone, name: "Điện thoại ảo", tint: "text-emerald-300", href: "/?app=phone", text: "Điện thoại trên trình duyệt; người được cấp quyền bật được máy Android 14 thật chạy trên mây." },
    ],
  },
];

const FAQ = (f) => [
  { q: "Có mất phí không?", a: "Không. Mọi tiện ích miễn phí, không cần tài khoản. Tính năng AI có lượt dùng mỗi ngày; tài khoản Telegram được admin duyệt dùng AI không giới hạn và lưu dữ liệu lên Cloud. Nếu muốn, bạn có thể quyên góp tự nguyện." },
  { q: "Có phải cài đặt gì không?", a: "Không. Mở bằng Chrome, Edge, Safari hay Firefox trên máy tính hoặc điện thoại. Muốn nhanh hơn, bấm \"Cài đặt\" để thêm ra màn hình chính như một ứng dụng – dùng được cả khi mất mạng." },
  { q: "Dữ liệu của tôi lưu ở đâu?", a: "Ghi chú, việc cần làm, nhật ký, lịch sử xem bói… lưu ngay trong trình duyệt của bạn. Chỉ khi tài khoản được duyệt mới đồng bộ lên máy chủ." },
  { q: "Lượt AI tính thế nào?", a: "Mỗi loại (Tarot, Kinh Dịch, giải mộng, hợp tuổi, xem ngày) có 3 lượt miễn phí mỗi ngày, AI Viết có 10 lượt, Chat AI có 15 tin nhắn; đặt lại lúc 0 giờ. AI lỗi thì không trừ lượt." },
  { q: "Máy Android trên mây là gì?", a: `Một chiếc Android 14 thật chạy trên máy chủ, điều khiển ngay trong cửa sổ trình duyệt; mỗi phiên tối đa ${f.minutes} phút và xoá sạch khi kết thúc. Chỉ mở cho người được cấp quyền.` },
];

const SHORTCUTS = [
  { keys: ["Ctrl", "K"], text: "Mở bảng lệnh ở mọi trang: tìm ứng dụng, lệnh, dán link, tính nhanh" },
  { keys: ["Ctrl", "Shift", "T"], text: "Đổi sang giao diện kế tiếp (hoặc Alt + Shift + T)" },
  { keys: ["↑", "↓", "Enter"], text: "Chọn và chạy lệnh trong bảng lệnh" },
  { keys: ["Esc"], text: "Đóng bảng lệnh / hộp thoại" },
  { keys: ["Tab"], text: "Lần nhấn đầu tiên hiện liên kết “Bỏ qua, tới nội dung chính”" },
];

const Kbd = ({ children }) => (
  <kbd className="min-w-7 rounded border border-white/15 bg-white/[0.05] px-1.5 py-0.5 text-center font-mono text-xs text-stone-200">{children}</kbd>
);

function Section({ icon: Icon, title, id, children }) {
  return (
    <section aria-labelledby={id} className="mt-14 first:mt-0">
      <h2 id={id} className="flex items-center gap-3 font-display text-2xl text-stone-100 sm:text-3xl">
        <Icon className="size-5 shrink-0 text-accent-300" aria-hidden="true" />
        {title}
      </h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

export default function AboutPage() {
  const f = serviceFacts();
  const total = GROUPS.reduce((n, g) => n + g.apps.length, 0);
  return (
    <CinemaShell kicker="Website của Trọng Đại · Giới thiệu" title="Mọi tiện ích trong một trang web">
      <JsonLd data={[
        { "@context": "https://schema.org", "@type": "AboutPage", name: `Giới thiệu · ${SITE_NAME}`, url: `${SITE_URL}/gioi-thieu`, inLanguage: "vi", description: metadata.description, isPartOf: { "@type": "WebSite", name: SITE_NAME, url: SITE_URL } },
        { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ(f).map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })) },
        { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
          { "@type": "ListItem", position: 1, name: "Sảnh", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "Giới thiệu", item: `${SITE_URL}/gioi-thieu` },
        ] },
      ]} />

      {/* Hero: web da tien ich + 2 nut hanh dong */}
      <div className="max-w-3xl">
        <p className="text-lg leading-relaxed text-stone-300 sm:text-xl">
          <strong className="font-semibold text-stone-100">{SITE_NAME}</strong> gom <strong className="font-semibold text-stone-100">{total}+ tiện ích</strong> vào
          một trang web: xem bói và ngày tốt, AI viết, ghi chú, giá vàng, tỷ giá, rạp phim, trò chơi… Mở là dùng, không cài đặt, không cần tài khoản.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link href="/" prefetch={false} className={buttonClass({ variant: "primary" })} data-testid="about-open-home">
            <LayoutGrid className="size-4" aria-hidden="true" /> Vào sảnh tiện ích
          </Link>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/?app=huyenhoc&tab=quesang" className={buttonClass({ variant: "secondary" })}>
            <Sparkles className="size-4" aria-hidden="true" /> Quẻ sáng hôm nay
          </a>
        </div>
        <ul className="mt-7 flex flex-wrap gap-2 text-sm text-stone-300" aria-label="Điểm nổi bật">
          {["Miễn phí", "Không cài đặt", "Dữ liệu trên máy bạn", "Dùng được khi mất mạng", "AI tiếng Việt"].map((t) => (
            <li key={t} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1">
              <BadgeCheck className="size-3.5 text-emerald-300" aria-hidden="true" /> {t}
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-14">
        {GROUPS.map((g) => (
          <Section key={g.id} icon={g.icon} title={g.title} id={g.id}>
            <ul className="grid gap-3 sm:grid-cols-2">
              {g.apps.map((a) => (
                <li key={a.name}>
                  {/* Tai lai toan trang: Desktop doc ?app= khi khoi dong -> mo thang ung dung */}
                  <a href={a.href} className="lg lg-flat lg-i flex h-full gap-4 rounded-[var(--glass-radius-lg)] p-4">
                    <span className="grid size-11 shrink-0 place-items-center rounded-tile border border-white/10 bg-white/[0.04]">
                      <a.icon className={`size-5 ${a.tint}`} strokeWidth={1.5} aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block font-medium text-stone-100">{a.name}</span>
                      <span className="mt-1 block text-sm leading-normal text-stone-400">{a.text}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </Section>
        ))}

        <Section icon={ShieldCheck} title="Câu hỏi thường gặp" id="hoi-dap">
          <div className="space-y-2">
            {FAQ(f).map((x) => (
              <details key={x.q} className="lg lg-flat group rounded-[var(--glass-radius)] px-4 py-3 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-4 font-medium text-stone-100">
                  {x.q}
                  <span aria-hidden="true" className="text-accent-300 transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-stone-300">{x.a}</p>
              </details>
            ))}
          </div>
        </Section>

        <Section icon={Palette} title="Bốn giao diện" id="giao-dien">
          <p className="mb-5 max-w-3xl leading-relaxed text-stone-300">
            Đổi tức thì, không tải lại trang, trong <strong className="text-stone-100">Hệ thống</strong>, bảng lệnh hoặc bằng phím tắt.
            Mỗi giao diện có màu, font chữ, độ bo góc, bóng đổ, ánh sáng và độ mờ kính riêng.
          </p>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {THEMES.map((t) => (
              <li key={t.id} data-theme={t.id}
                className="neon-frame relative isolate flex min-h-[9rem] flex-col justify-between overflow-hidden rounded-panel bg-[var(--bg)] p-4 text-stone-200">
                <span aria-hidden="true" className="theme-bg pointer-events-none absolute inset-0 -z-10" />
                <span aria-hidden="true" className="pointer-events-none absolute -right-6 -top-8 -z-10 size-24 rounded-full bg-[var(--glow-a)] blur-2xl" />
                <span>
                  <span className="block text-lg font-semibold leading-tight text-stone-100">{t.label}</span>
                  <span className="mt-2 block text-sm leading-normal text-stone-400">{t.tagline}</span>
                </span>
                <span className="mt-3 flex items-center gap-1.5">
                  <span aria-hidden="true" className="size-3 rounded-full bg-accent-400" />
                  <span aria-hidden="true" className="size-3 rounded-full bg-blood-500" />
                  <span aria-hidden="true" className="size-3 rounded-full bg-stone-300" />
                  <span className="ml-auto truncate text-xs text-stone-400">{t.fonts}</span>
                </span>
              </li>
            ))}
          </ul>
        </Section>

        <Section icon={Keyboard} title="Phím tắt" id="phim-tat">
          <dl className="lg lg-2 divide-y divide-[var(--hairline)] rounded-[var(--glass-radius-lg)]">
            {SHORTCUTS.map((s) => (
              <div key={s.text} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-6">
                <dt className="flex shrink-0 items-center gap-1 sm:w-48">
                  {s.keys.map((k, i) => <span key={k} className="flex items-center gap-1">{i > 0 && <span aria-hidden="true" className="text-stone-500">+</span>}<Kbd>{k}</Kbd></span>)}
                </dt>
                <dd className="text-sm text-stone-300">{s.text}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section icon={ShieldCheck} title="Riêng tư và dữ liệu" id="rieng-tu">
          <ul className="max-w-3xl list-disc space-y-2 pl-5 leading-relaxed text-stone-300 marker:text-accent-400">
            <li>Không cần tài khoản: ghi chú, việc cần làm, nhật ký, phim, bookmark và giao diện lưu trong trình duyệt của bạn.</li>
            <li>Đăng nhập chỉ lưu Telegram ID và username. Không quảng cáo theo dõi, không bán dữ liệu.</li>
            <li>
              Chi tiết trong{" "}
              <Link href="/chinh-sach-bao-mat" prefetch={false} className="text-accent-200 underline underline-offset-4 hover:text-accent-100">Chính sách quyền riêng tư</Link> và{" "}
              <Link href="/dieu-khoan" prefetch={false} className="text-accent-200 underline underline-offset-4 hover:text-accent-100">Điều khoản sử dụng</Link>.
            </li>
          </ul>
        </Section>

        <section aria-label="Bắt đầu" className="lg lg-2 mt-14 flex flex-col items-start gap-4 rounded-[var(--glass-radius-lg)] p-6 sm:flex-row sm:items-center">
          <Flame className="size-6 shrink-0 text-accent-300" aria-hidden="true" />
          <p className="flex-1 text-stone-300">Mọi thứ bạn cần mỗi ngày, gói gọn trong một trang.</p>
          <div className="flex flex-wrap gap-2">
            <Link href="/" prefetch={false} className={buttonClass({ variant: "primary" })}>
              Vào sảnh <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link href="/tai-khoan" prefetch={false} className={buttonClass({ variant: "secondary" })}>
              <Command className="size-4" aria-hidden="true" /> Tài khoản
            </Link>
          </div>
        </section>
      </div>
    </CinemaShell>
  );
}
