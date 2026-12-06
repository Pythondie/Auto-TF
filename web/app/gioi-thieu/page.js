// Trang Gioi thieu - server component tinh (khong JS rieng). Xem truoc theme bang data-theme tren tung the
// (mau / glow / bo goc / nen cua tung theme; font KE THUA trang hien tai -> khong tai them ~250KB font cua 3 theme kia)
// (khong style inline -> hop CSP nonce). Noi dung tieng Viet, giu tinh than "Loi sam" / Hau Tuoc Tro Tan.
import Link from "next/link";
import {
  Activity, ArrowRight, BadgeCheck, Calculator, Clapperboard, Code2, Command, Database, Flame, Gamepad2, Gem, Keyboard,
  LogIn, MonitorSmartphone, MoonStar, Palette, Power, QrCode, ShieldCheck, Smartphone, Sparkles, TestTubeDiagonal,
  Timer, UserRoundCog, Workflow,
} from "lucide-react";
import { CinemaShell } from "../cinema/_ui/ui";
import { buttonClass } from "../_ui/Button";
import { THEMES } from "@/lib/themes";
import { SITE_NAME, SITE_URL, pageMeta } from "@/lib/seo";
import { serviceFacts, vnd } from "@/lib/legal";
import JsonLd from "../_components/JsonLd";

export const metadata = pageMeta({
  title: "Cloud Phone – điện thoại Android trên mây",
  description: "Tộc vinhuni Cloud Phone: máy Android 14 thật chạy trên đám mây, mở ngay trong trình duyệt trên máy tính, iPhone hay Chromebook. Không cài đặt, dùng xong tự xoá. Kèm Rạp phim, Máy tính, Kho dữ liệu và Trạm Game.",
  path: "/gioi-thieu",
});

const USES = [
  { icon: MonitorSmartphone, title: "Chạy app chỉ có trên Android", text: "Dùng ứng dụng Android ngay trên máy tính, iPhone, iPad hay Chromebook – không cần mua thêm điện thoại." },
  { icon: TestTubeDiagonal, title: "Thử app lạ mà không lo", text: "Cài thử ứng dụng, mở link đáng ngờ trên một máy riêng. Hết phiên, máy bị xoá sạch, điện thoại thật không bị ảnh hưởng." },
  { icon: UserRoundCog, title: "Tách biệt khỏi máy chính", text: "Một môi trường Android sạch, không dính danh bạ, ảnh hay tài khoản trên điện thoại của bạn." },
  { icon: Code2, title: "Kiểm thử cho lập trình viên", text: "Xem web hoặc app của bạn chạy trên Android 14 thật, chụp màn hình, thử giao diện cảm ứng." },
];

const STEPS = [
  { icon: LogIn, title: "Đăng nhập Telegram", text: "Bấm Start trong bot – không mật khẩu, không số điện thoại." },
  { icon: QrCode, title: "Nâng cấp VIP", text: "Quét VietQR bằng app ngân hàng bất kỳ, admin duyệt qua Telegram." },
  { icon: Power, title: "Bấm “Bật máy”", text: "Khoảng 1 phút sau, màn hình Android hiện ngay trong cửa sổ trình duyệt." },
];

const FAQ = (f) => [
  { q: "Có phải cài phần mềm gì không?", a: "Không. Cloud Phone chạy trên máy chủ, bạn chỉ cần Chrome, Edge, Safari hoặc Firefox bản mới trên máy tính hay điện thoại. Có thể bật toàn màn hình và dán chữ từ máy của bạn vào." },
  { q: "Dữ liệu trong máy có được giữ lại không?", a: `Không. Mỗi phiên là một máy mới; khi hết ${f.minutes} phút, khi bạn bấm tắt hoặc rời tab quá 5 phút, máy và mọi thứ bên trong bị xoá. Hãy tự lưu những gì cần giữ.` },
  { q: "Có nên đăng nhập ngân hàng hay tài khoản chính không?", a: "Không nên. Máy chạy trên hạ tầng đám mây dùng chung – chỉ dùng cho việc thử nghiệm, app phụ, tài khoản không quan trọng." },
  { q: "Vì sao đôi khi phải chờ máy?", a: "Số máy có hạn và dùng chung cho mọi VIP. Giờ cao điểm có thể phải chờ vài phút để có máy trống." },
  { q: "Không mua VIP thì dùng được gì?", a: "Điện thoại ảo trên trình duyệt (ghi chú, danh bạ, đồng hồ), Rạp phim, Pomodoro, Tử vi · Tarot · Kinh Dịch, Máy tính, Kho dữ liệu… đều miễn phí, không cần tài khoản." },
];

const APPS = [
  { icon: Clapperboard, name: "Rạp phim", tint: "text-rose-300", text: "Dán link YouTube, HLS, kênh TV mở; thư viện phim TMDB, phòng xem chung." },
  { icon: Timer, name: "Pomodoro", tint: "text-orange-300", text: "Chế độ học 25/5: việc cần làm, mục tiêu ngày, âm nền mưa / sóng, thống kê 7 ngày." },
  { icon: MoonStar, name: "Tử vi · Tarot · Kinh Dịch", tint: "text-violet-300", text: "Lịch âm, mệnh, vận trình hôm nay, hướng nhà Bát Trạch, Tarot Rider–Waite 78 lá với 12 kiểu trải và gieo quẻ Kinh Dịch 64 quẻ." },
  { icon: Calculator, name: "Máy tính", tint: "text-accent-300", text: "Biểu thức, đổi hệ DEC / HEX / BIN, lịch sử phép tính." },
  { icon: Database, name: "Kho dữ liệu", tint: "text-emerald-300", text: "Phim, bookmark, ghi chú: nhập / xuất JSON, đồng bộ khi là VIP." },
  { icon: Gamepad2, name: "Trạm Game", tint: "text-accent-300", text: "Máy chơi game cổ điển NES / SNES / GBA ngay trên trình duyệt." },
  { icon: Activity, name: "Hệ thống", tint: "text-sky-300", text: "Bộ nhớ, ngoại tuyến, đổi giao diện và kiểm tra sức khỏe máy chủ." },
  { icon: Workflow, name: "Automation Control", tint: "text-violet-400", text: "Dành cho admin: chạy và theo dõi workflow, xác thực qua Telegram." },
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
  const specs = [
    ["Hệ điều hành", "Android 14 thật (không phải giả lập trên trình duyệt)"],
    ["Truy cập", "Mọi trình duyệt hiện đại – máy tính, điện thoại, máy tính bảng"],
    ["Chất lượng hình", "Mượt 960×600 · Cân bằng 1280×800 · Nét 1600×1000"],
    ["Thời lượng", `Tối đa ${f.minutes} phút / phiên · ${f.daily} phiên / ngày (đặt lại 07:00 giờ VN)`],
    ["Dữ liệu", "Xoá sạch khi kết thúc phiên – mỗi lần bật là một máy mới"],
    ["Điều khiển", "Chuột, cảm ứng, bàn phím, clipboard, toàn màn hình"],
  ];
  return (
    <CinemaShell kicker="Tộc vinhuni · Cloud Phone" title="Android trên mây">
      <JsonLd data={[
        { "@context": "https://schema.org", "@type": "AboutPage", name: `Giới thiệu · ${SITE_NAME}`, url: `${SITE_URL}/gioi-thieu`, inLanguage: "vi", description: metadata.description, isPartOf: { "@type": "WebSite", name: SITE_NAME, url: SITE_URL } },
        {
          "@context": "https://schema.org", "@type": "Service", name: "Cloud Phone", serviceType: "Điện thoại Android trên đám mây", provider: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
          areaServed: "VN", url: `${SITE_URL}/gioi-thieu`,
          offers: { "@type": "Offer", price: String(f.amount), priceCurrency: "VND", url: `${SITE_URL}/pricing`, description: `Gói VIP ${f.days} ngày` },
        },
        { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ(f).map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })) },
        { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
          { "@type": "ListItem", position: 1, name: "Sảnh", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "Giới thiệu", item: `${SITE_URL}/gioi-thieu` },
        ] },
      ]} />

      {/* Hero: Cloud Phone la gi + 2 nut hanh dong */}
      <div className="max-w-3xl">
        <p className="text-lg leading-relaxed text-stone-300 sm:text-xl">
          <strong className="font-semibold text-stone-100">Cloud Phone</strong> là một chiếc điện thoại <strong className="font-semibold text-stone-100">Android 14 thật</strong> chạy
          trên máy chủ đám mây. Bạn điều khiển nó ngay trong trình duyệt – trên máy tính, iPhone hay Chromebook – không cài đặt gì, dùng xong tự xoá sạch.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          {/* Tai lai toan trang: Desktop doc ?app=phone khi khoi dong -> mo thang ung dung Dien thoai */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/?app=phone" className={buttonClass({ variant: "primary" })} data-testid="about-open-phone">
            <Smartphone className="size-4" aria-hidden="true" /> Mở Cloud Phone
          </a>
          <Link href="/pricing" prefetch={false} className={buttonClass({ variant: "secondary" })}>
            <Gem className="size-4" aria-hidden="true" /> VIP {vnd(f.amount)} / {f.days} ngày
          </Link>
        </div>
        <ul className="mt-7 flex flex-wrap gap-2 text-sm text-stone-300" aria-label="Điểm nổi bật">
          {["Android 14 thật", "Không cài đặt", `${f.minutes} phút / phiên`, "Dùng xong xoá sạch", "Thanh toán VietQR"].map((t) => (
            <li key={t} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1">
              <BadgeCheck className="size-3.5 text-emerald-300" aria-hidden="true" /> {t}
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-14">
        <Section icon={Sparkles} title="Dùng Cloud Phone để làm gì?" id="cong-dung">
          <ul className="grid gap-3 sm:grid-cols-2">
            {USES.map((u) => (
              <li key={u.title} className="glass-fill neon-frame flex gap-4 rounded-panel p-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-tile border border-white/10 bg-white/[0.04]">
                  <u.icon className="size-5 text-emerald-300" strokeWidth={1.5} aria-hidden="true" />
                </span>
                <span>
                  <span className="block font-medium text-stone-100">{u.title}</span>
                  <span className="mt-1 block text-sm leading-normal text-stone-400">{u.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </Section>

        <Section icon={Power} title="Bắt đầu trong 3 bước" id="bat-dau">
          <ol className="grid gap-3 sm:grid-cols-3">
            {STEPS.map((st, i) => (
              <li key={st.title} className="glass-fill neon-frame rounded-panel p-4">
                <span className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-accent-300">
                  <st.icon className="size-4" aria-hidden="true" /> Bước {i + 1}
                </span>
                <span className="mt-2 block font-medium text-stone-100">{st.title}</span>
                <span className="mt-1 block text-sm leading-normal text-stone-400">{st.text}</span>
              </li>
            ))}
          </ol>
        </Section>

        <Section icon={Timer} title="Thông số và hạn mức" id="thong-so">
          <dl className="glass-fill neon-frame divide-y divide-[var(--hairline)] rounded-panel">
            {specs.map(([k, v]) => (
              <div key={k} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:gap-6">
                <dt className="shrink-0 text-sm font-medium text-stone-200 sm:w-40">{k}</dt>
                <dd className="text-sm text-stone-300">{v}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section icon={ShieldCheck} title="Câu hỏi thường gặp" id="hoi-dap">
          <div className="space-y-2">
            {FAQ(f).map((x) => (
              <details key={x.q} className="glass-fill neon-frame group rounded-panel px-4 py-3 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-4 font-medium text-stone-100">
                  {x.q}
                  <span aria-hidden="true" className="text-accent-300 transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-stone-300">{x.a}</p>
              </details>
            ))}
          </div>
        </Section>

        <Section icon={Command} title="Ngoài Cloud Phone" id="ung-dung">
          <p className="mb-5 max-w-3xl leading-relaxed text-stone-300">
            Cloud Phone nằm trong một hệ điều hành web nhỏ phong cách dark-fantasy. Mở sảnh là có đồng hồ, Lời sấm mỗi ngày và các ứng dụng miễn phí:
          </p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {APPS.map((a) => (
              <li key={a.name} className="glass-fill neon-frame flex gap-4 rounded-panel p-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-tile border border-white/10 bg-white/[0.04]">
                  <a.icon className={`size-5 ${a.tint}`} strokeWidth={1.5} aria-hidden="true" />
                </span>
                <span>
                  <span className="block font-medium text-stone-100">{a.name}</span>
                  <span className="mt-1 block text-sm leading-normal text-stone-400">{a.text}</span>
                </span>
              </li>
            ))}
          </ul>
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
          <dl className="glass-fill neon-frame divide-y divide-[var(--hairline)] rounded-panel">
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
            <li>Không cần tài khoản để dùng sảnh: phim, bookmark, ghi chú và giao diện lưu trong trình duyệt của bạn.</li>
            <li>Đăng nhập chỉ lưu Telegram ID và username. Không quảng cáo theo dõi, không bán dữ liệu.</li>
            <li>
              Chi tiết trong{" "}
              <Link href="/chinh-sach-bao-mat" prefetch={false} className="text-accent-200 underline underline-offset-4 hover:text-accent-100">Chính sách bảo mật</Link> và{" "}
              <Link href="/dieu-khoan" prefetch={false} className="text-accent-200 underline underline-offset-4 hover:text-accent-100">Điều khoản sử dụng</Link>.
            </li>
          </ul>
        </Section>

        <section aria-label="Bắt đầu" className="glass-fill neon-frame mt-14 flex flex-col items-start gap-4 rounded-panel p-6 sm:flex-row sm:items-center">
          <Flame className="size-6 shrink-0 text-accent-300" aria-hidden="true" />
          <p className="flex-1 text-stone-300">Một chiếc Android thật đang chờ trong đám mây.</p>
          <div className="flex flex-wrap gap-2">
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/?app=phone" className={buttonClass({ variant: "primary" })}>
              <Smartphone className="size-4" aria-hidden="true" /> Mở Cloud Phone
            </a>
            <Link href="/" prefetch={false} className={buttonClass({ variant: "secondary" })}>
              Vào sảnh <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>
    </CinemaShell>
  );
}
