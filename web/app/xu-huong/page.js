// /xu-huong - video / bai noi bat theo chu de tu YouTube, TikTok, Reddit, Instagram (Monid, mien phi). Render tu may chu, khong
// can JS. Moi khoi ghi ro nguon + gio cap nhat that; nguon loi -> ban cu kem ghi chu, khong co gi -> noi ro.
// Chua cau hinh MONID_API_KEY -> 404 (trang an, khong vao sitemap).
import { notFound } from "next/navigation";
import { CinemaShell, Glass } from "../cinema/_ui/ui";
import { pageMeta } from "@/lib/seo";
import { updatedAt, staleText } from "@/lib/data/format";
import { monidEnabled } from "@/lib/monid/server";
import { SOURCES, SOURCE_NAME, TOPICS, trendTopic } from "@/lib/monid/trends";
import AutoRefresh from "./AutoRefresh";

const DESCRIPTION = "Video và bài viết đang được xem nhiều theo chủ đề Công nghệ, Giải trí, Tài chính từ YouTube, TikTok, Reddit và Instagram – cập nhật vài giờ một lần, ghi rõ nguồn và thời điểm lấy dữ liệu.";

export const metadata = pageMeta({ title: "Xu hướng mạng xã hội", description: DESCRIPTION, path: "/xu-huong", dash: true });
// CSP nonce -> render theo request; du lieu lay tu Data Cache (8 gio) nen khong ton luot Monid moi lan xem
export const dynamic = "force-dynamic";
// KHONG dat maxDuration rieng: moi gia tri moi = 1 nhom function moi tren Vercel (Hobby toi da 12 / deployment).
// Mac dinh du an = 300 s (fluid compute) -> du cho luot Monid chay nen (after) toi ~110 s.

const NUM = new Intl.NumberFormat("vi-VN", { notation: "compact", maximumFractionDigits: 1 });
const fmt = (n) => (n === null || n === undefined ? null : NUM.format(n));

function ago(iso) {
  if (!iso) return null;
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} phút trước`;
  if (s < 86400) return `${Math.round(s / 3600)} giờ trước`;
  if (s < 30 * 86400) return `${Math.round(s / 86400)} ngày trước`;
  return `${Math.round(s / (30 * 86400))} tháng trước`;
}

function duration(sec) {
  if (!sec) return null;
  const m = Math.floor(sec / 60);
  const s = String(sec % 60).padStart(2, "0");
  return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

function Stats({ item }) {
  const parts = [
    item.views !== null && `${fmt(item.views)} lượt xem`,
    item.likes !== null && (item.likes > 0 || item.source === "reddit") && `${fmt(item.likes)} ${item.source === "reddit" ? "điểm" : "thích"}`, // 0 thich = thuong la bi an
    item.comments !== null && `${fmt(item.comments)} bình luận`,
    ago(item.postedAt),
  ].filter(Boolean);
  return parts.length ? <p className="mt-1 text-xs text-stone-500">{parts.join(" · ")}</p> : null;
}

function Item({ item }) {
  const by = item.source === "reddit" && item.community ? `r/${item.community}` : item.author;
  return (
    <li className="min-w-0">
      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer nofollow ugc"
        className="group flex min-h-11 gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-white/[0.05]"
      >
        {item.thumb && (
          <span className="relative block aspect-video w-28 shrink-0 overflow-hidden rounded-lg bg-white/[0.04] sm:w-32">
            {/* eslint-disable-next-line @next/next/no-img-element -- anh ngoai (i.ytimg.com), next/image chen style inline vi pham CSP */}
            <img src={item.thumb} alt="" width={320} height={180} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="size-full object-cover" />
            {duration(item.durationSeconds) && (
              <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1 font-mono text-[10px] text-stone-100">{duration(item.durationSeconds)}</span>
            )}
          </span>
        )}
        <span className="min-w-0">
          <span className="line-clamp-2 text-sm text-stone-100 group-hover:text-accent-100">{item.title}</span>
          {by && <span className="mt-0.5 block truncate text-xs text-stone-400">{by}</span>}
          <Stats item={item} />
        </span>
      </a>
    </li>
  );
}

function Block({ source, block, pending, topic }) {
  return (
    <Glass className="p-4 sm:p-5">
      <h3 className="font-display text-xl text-stone-100">{SOURCE_NAME[source]}</h3>
      {source === "instagram" && (
        <p className="mt-0.5 text-xs text-stone-500">
          Bài gần đây của{" "}
          <a href={`https://www.instagram.com/${topic.instagram}/`} target="_blank" rel="noopener noreferrer nofollow" className="underline decoration-white/30 underline-offset-2 hover:text-stone-300">
            @{topic.instagram}
          </a>
        </p>
      )}
      {!block ? (
        <p className="mt-3 text-sm text-stone-400">
          {pending ? "Đang lấy dữ liệu mới – trang tự cập nhật khi có (thường dưới 1 phút)." : "Chưa có dữ liệu – nguồn đang cập nhật. Vui lòng quay lại sau."}
        </p>
      ) : block.items.length === 0 ? (
        <p className="mt-3 text-sm text-stone-400">Chưa tìm thấy nội dung nổi bật cho chủ đề này.</p>
      ) : (
        <ol className="mt-2 space-y-1">
          {block.items.map((it) => <Item key={it.id} item={it} />)}
        </ol>
      )}
      {block && (
        <p className="mt-3 border-t border-white/10 pt-2 text-xs text-stone-500">
          {block.stale ? staleText(block.fetchedAt) : `Cập nhật lần cuối: ${updatedAt(block.fetchedAt)}`} · Nguồn: {SOURCE_NAME[source]} (qua Monid)
        </p>
      )}
    </Glass>
  );
}

export default async function XuHuongPage() {
  if (!monidEnabled()) notFound();
  const data = await Promise.all(TOPICS.map((t) => trendTopic(t.id)));
  const pending = data.some((d) => d.pending && SOURCES.some((src) => !d.blocks[src]));
  return (
    <CinemaShell kicker="Website của Trọng Đại" title="Xu hướng mạng xã hội">
      {pending && <AutoRefresh />}
      <p className="max-w-3xl text-[15px] leading-relaxed text-stone-300">
        Video và bài viết đang được xem nhiều theo từng chủ đề, lấy từ YouTube, TikTok, Reddit và Instagram. Danh sách sắp
        theo lượt xem (Reddit: theo điểm; Instagram: bài gần đây của một tài khoản tiêu biểu, theo lượt thích), làm mới vài
        giờ một lần.
      </p>
      <nav aria-label="Chủ đề" className="mt-5 flex flex-wrap gap-2">
        {TOPICS.map((t) => (
          <a key={t.id} href={`#${t.id}`} className="inline-flex min-h-11 items-center rounded-full border border-white/15 bg-white/[0.06] px-4 text-sm text-stone-200 hover:bg-white/[0.12]">
            {t.name}
          </a>
        ))}
      </nav>
      {TOPICS.map((t, i) => (
        <section key={t.id} id={t.id} aria-labelledby={`${t.id}-h`} className="mt-10 scroll-mt-24">
          <h2 id={`${t.id}-h`} className="font-display text-3xl text-stone-100">{t.name}</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {SOURCES.map((s) => <Block key={s} source={s} block={data[i].blocks[s]} pending={data[i].pending} topic={t} />)}
          </div>
        </section>
      ))}
      <p className="mt-10 max-w-3xl text-xs leading-relaxed text-stone-500">
        Nội dung thuộc về tác giả và nền tảng gốc; trang chỉ hiển thị tiêu đề, số liệu công khai và liên kết tới bài gốc.
        Số liệu là con số công khai tại thời điểm lấy, có thể đã thay đổi. Bấm vào một mục để mở trên nền tảng gốc.
      </p>
    </CinemaShell>
  );
}
