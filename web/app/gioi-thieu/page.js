// Trang Gioi thieu - server component tinh (khong JS rieng). Xem truoc theme bang data-theme tren tung the
// (mau / glow / bo goc / nen cua tung theme; font KE THUA trang hien tai -> khong tai them ~250KB font cua 3 theme kia)
// (khong style inline -> hop CSP nonce). Noi dung tieng Viet, giu tinh than "Loi sam" / Hau Tuoc Tro Tan.
import Link from "next/link";
import {
  Activity, ArrowRight, Calculator, Clapperboard, Command, Database, Flame, Gamepad2, Globe, Keyboard,
  Palette, RotateCcw, ScrollText, ShieldCheck, Smartphone, TabletSmartphone, Workflow, Zap,
} from "lucide-react";
import { CinemaShell } from "../cinema/_ui/ui";
import { buttonClass } from "../_ui/Button";
import { THEMES } from "@/lib/themes";
import { SITE_NAME, SITE_URL, pageMeta } from "@/lib/seo";
import JsonLd from "../_components/JsonLd";

export const metadata = pageMeta({
  title: "Giới thiệu",
  description: "Tộc vinhuni là một WebOS dark-fantasy chạy ngay trong trình duyệt: Lời sấm mỗi ngày, Rạp phim, Trình duyệt, Short Feed, Kho dữ liệu, Trạm Game và 4 giao diện Tro Tàn, Huyết Nguyệt, Băng Giá, Cổ Tự.",
  path: "/gioi-thieu",
});

const APPS = [
  { icon: Workflow, name: "Automation Control", tint: "text-violet-400", text: "Chạy và theo dõi workflow GitHub Actions, xác thực qua Telegram." },
  { icon: Calculator, name: "Máy tính", tint: "text-accent-300", text: "Biểu thức, đổi hệ DEC / HEX / BIN, lịch sử phép tính." },
  { icon: Globe, name: "Trình duyệt", tint: "text-slate-300", text: "Nhiều tab, chế độ đọc sạch quảng cáo, dấu trang trên máy." },
  { icon: Clapperboard, name: "Rạp phim", tint: "text-rose-300", text: "Dán link YouTube, HLS, kênh TV mở; thư viện phim TMDB." },
  { icon: Smartphone, name: "Short Feed", tint: "text-violet-300", text: "Cuộn video ngắn theo chiều dọc như mạng xã hội, không thuật toán." },
  { icon: TabletSmartphone, name: "Điện thoại ảo", tint: "text-emerald-300", text: "Ghi chú, danh bạ, đồng hồ chạy ngay trên trình duyệt; VIP mở máy Cloud Android 14 thật." },
  { icon: Database, name: "Kho dữ liệu", tint: "text-emerald-300", text: "Phim, bookmark, ghi chú: nhập / xuất JSON, đồng bộ khi là VIP." },
  { icon: Activity, name: "Hệ thống", tint: "text-sky-300", text: "Bộ nhớ, ngoại tuyến, đổi giao diện và kiểm tra sức khỏe máy chủ." },
  { icon: Gamepad2, name: "Trạm Game", tint: "text-accent-300", text: "Máy chơi game cổ điển NES / SNES / GBA ngay trên trình duyệt." },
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
  return (
    <CinemaShell kicker="Tộc vinhuni · Giới thiệu" title="Ngọn lửa trong tro">
      <JsonLd data={[
        { "@context": "https://schema.org", "@type": "AboutPage", name: `Giới thiệu · ${SITE_NAME}`, url: `${SITE_URL}/gioi-thieu`, inLanguage: "vi", description: metadata.description, isPartOf: { "@type": "WebSite", name: SITE_NAME, url: SITE_URL } },
        { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
          { "@type": "ListItem", position: 1, name: "Sảnh", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "Giới thiệu", item: `${SITE_URL}/gioi-thieu` },
        ] },
      ]} />
      <div className="max-w-3xl">
        <p className="text-lg leading-relaxed text-stone-300">
          <strong className="font-semibold text-stone-100">Tộc vinhuni</strong> là một hệ điều hành nhỏ chạy ngay trong trình duyệt,
          dựng theo phong cách dark-fantasy. Không cài đặt, không bắt buộc tài khoản. Mở ra là có sảnh, đồng hồ,
          bảy ứng dụng và một Lời sấm mới mỗi ngày.
        </p>
        <figure className="mt-8 border-l-2 border-accent-400/60 pl-5">
          <blockquote className="font-display text-2xl italic leading-snug text-stone-100">
            “Ta không sợ bóng đêm. Ta là kẻ thắp nến giữa lòng nó.”
          </blockquote>
          <figcaption className="mt-2 font-mono text-xs uppercase tracking-[0.3em] text-stone-400">Hầu Tước Tro Tàn</figcaption>
        </figure>
      </div>

      <div className="mt-14">
        <Section icon={ScrollText} title="Lời sấm mỗi ngày" id="loi-sam">
          <p className="max-w-3xl leading-relaxed text-stone-300">
            Mỗi sáng, Hầu Tước Tro Tàn gửi một câu sấm truyền mới lên sảnh, ngắn, u tối nhưng không tuyệt vọng.
            Nếu nguồn sấm im lặng, sảnh vẫn có câu dự phòng từ kho lưu trữ, nên bạn không bao giờ gặp màn hình trống.
          </p>
        </Section>

        <Section icon={Command} title="Tám cánh cửa trong sảnh" id="ung-dung">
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
            <li>Local-first: phim, bookmark, ghi chú và giao diện lưu trong trình duyệt của bạn.</li>
            <li>Không quảng cáo, không bán dữ liệu. Khóa API chỉ nằm ở máy chủ, không bao giờ gửi xuống trình duyệt.</li>
            <li>Gói VIP thêm sao lưu Cloud để dùng chung trên nhiều thiết bị.</li>
          </ul>
        </Section>

        <Section icon={Zap} title="Nhanh và dễ tiếp cận" id="cong-nghe">
          <ul className="max-w-3xl list-disc space-y-2 pl-5 leading-relaxed text-stone-300 marker:text-accent-400">
            <li>Ứng dụng chỉ tải khi bạn mở, và tải trước khi bạn rê chuột vào biểu tượng.</li>
            <li>Font tự lưu trữ, hiệu ứng 150–300ms, tôn trọng thiết lập “giảm chuyển động”.</li>
            <li>Điều hướng hoàn toàn bằng bàn phím, nhãn tiếng Việt cho trình đọc màn hình, vùng chạm ≥ 44px.</li>
          </ul>
        </Section>

        <section aria-label="Bắt đầu" className="glass-fill neon-frame mt-14 flex flex-col items-start gap-4 rounded-panel p-6 sm:flex-row sm:items-center">
          <Flame className="size-6 shrink-0 text-accent-300" aria-hidden="true" />
          <p className="flex-1 text-stone-300">Ngọn nến đã thắp. Sảnh đang chờ bạn.</p>
          <div className="flex flex-wrap gap-2">
            <Link href="/" prefetch={false} className={buttonClass({ variant: "primary" })}>
              Vào sảnh <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            {/* Tai lai toan trang: Desktop doc ?onboarding=1 khi khoi dong */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/?onboarding=1" className={buttonClass({ variant: "secondary" })}>
              <RotateCcw className="size-4" aria-hidden="true" /> Xem lại hướng dẫn
            </a>
          </div>
        </section>
      </div>
    </CinemaShell>
  );
}
