"use client";

// "Mọi người nói gì": binh luan noi bat duoi trailer (YouTube) + thao luan Reddit cua 1 tua (Monid, mien phi).
// Chi tai khi khoi cuon vao man hinh (IntersectionObserver) -> mo trang phim khong ton luot. Server chua bat Monid
// -> trang khong render khoi nay (page.js). Noi dung tu nguoi dung ben ngoai: chi hien chu thuan, ghi ro nguon.
import { useEffect, useRef, useState } from "react";
import { ExternalLink, MessageSquareText } from "lucide-react";
import { api } from "../../_lib/api";
import { updatedAt } from "@/lib/data/format";
import { Skeleton } from "../../_ui/Skeleton";
import { Glass } from "./ui";

const NUM = new Intl.NumberFormat("vi-VN", { notation: "compact", maximumFractionDigits: 1 });

const LIMIT_CODES = new Set(["quota", "cooldown", "rate_limited"]);
/** Ly do khi chua lay duoc: het luot mien phi trong ngay / loi tam thoi. */
const failText = (code, what, retrying) =>
  retrying && code === "timeout" ? `Nguồn phản hồi chậm – đang lấy ${what}…`
  : LIMIT_CODES.has(code) ? `Đã hết lượt lấy ${what} miễn phí – vui lòng quay lại sau.` : `Chưa tải được ${what} – vui lòng quay lại sau.`;

function Foot({ section, source }) {
  return section ? <p className="mt-3 border-t border-white/[0.06] pt-2 text-xs text-stone-500">Cập nhật lần cuối: {updatedAt(section.fetchedAt)} · Nguồn: {source}</p> : null;
}

function Comments({ section, trailer, error, retrying }) {
  if (!trailer) return <p className="text-sm text-stone-400">Phim này chưa có trailer YouTube nên chưa có bình luận.</p>;
  if (!section) return <p className="text-sm text-stone-400">{failText(error, "bình luận", retrying)}</p>;
  if (!section.items.length) return <p className="text-sm text-stone-400">Trailer này đã tắt bình luận hoặc chưa có bình luận công khai.</p>;
  return (
    <ul className="space-y-2">
      {section.items.map((c) => (
        <li key={c.id} className="rounded-xl border border-white/[0.06] bg-black/20 p-2.5">
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-stone-200">{c.text}</p>
          <p className="mt-1 text-xs text-stone-500">{[c.author, c.likes > 0 && `${NUM.format(c.likes)} thích`].filter(Boolean).join(" · ")}</p>
        </li>
      ))}
    </ul>
  );
}

function Reddit({ section, error, retrying }) {
  if (!section) return <p className="text-sm text-stone-400">{failText(error, "thảo luận", retrying)}</p>;
  if (!section.items.length) return <p className="text-sm text-stone-400">Chưa thấy bài thảo luận nào về phim này trên Reddit.</p>;
  return (
    <ul className="space-y-1">
      {section.items.map((p) => (
        <li key={p.id}>
          <a href={p.url} target="_blank" rel="noopener noreferrer nofollow ugc" className="group flex min-h-11 items-start gap-2 rounded-lg px-2 py-2 hover:bg-white/[0.04]">
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 text-sm text-stone-200 group-hover:text-accent-100">{p.title}</span>
              <span className="mt-0.5 block text-xs text-stone-500">
                {[p.community && `r/${p.community}`, p.likes !== null && `${NUM.format(p.likes)} điểm`, p.comments !== null && `${NUM.format(p.comments)} bình luận`].filter(Boolean).join(" · ")}
              </span>
            </span>
            <ExternalLink className="mt-0.5 size-3.5 shrink-0 text-stone-500" aria-hidden="true" />
          </a>
        </li>
      ))}
    </ul>
  );
}

export default function SocialBuzz({ id }) {
  const ref = useRef(null);
  const [state, setState] = useState({ status: "idle", data: null });

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let alive = true;
    let started = false;
    let retryTimer;
    const fetchOnce = (retry) =>
      api(`/api/movies/${id}/social`)
        .then((data) => {
          if (!alive) return;
          // Nguon cham (timeout): Monid van chay xong -> thu lai 1 lan sau 12 giay (khong ton them luot)
          const slow = !retry && data.enabled && Object.values(data.errors || {}).includes("timeout");
          setState({ status: data.enabled ? "done" : "off", data, retrying: slow });
          if (slow) retryTimer = setTimeout(() => fetchOnce(true), 12_000);
        })
        .catch((err) => alive && setState((prev) => (retry && prev.data ? { ...prev, retrying: false } : { status: err.status === 404 ? "off" : "error", data: null })));
    const load = () => {
      if (started) return;
      started = true;
      setState({ status: "loading", data: null });
      fetchOnce(false);
    };
    if (typeof IntersectionObserver === "undefined") {
      load();
      return () => { alive = false; clearTimeout(retryTimer); };
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        load();
      }
    }, { rootMargin: "200px" });
    io.observe(el);
    return () => { alive = false; io.disconnect(); clearTimeout(retryTimer); };
  }, [id]);

  if (state.status === "off") return null;
  const d = state.data;
  return (
    <section ref={ref} aria-labelledby="buzz-h" className="mt-8">
      <h2 id="buzz-h" className="flex items-center gap-2 font-display text-2xl text-stone-100">
        <MessageSquareText className="size-5 text-stone-500" aria-hidden="true" /> Mọi người nói gì
      </h2>
      {state.status === "error" ? (
        <p className="mt-3 text-sm text-stone-400">Chưa tải được bình luận – vui lòng thử lại sau.</p>
      ) : state.status !== "done" ? (
        <div className="mt-4 grid gap-4 lg:grid-cols-2" aria-busy="true">
          <Skeleton className="h-40 rounded-2xl" />
          <Skeleton className="h-40 rounded-2xl" />
        </div>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Glass className="p-4 sm:p-5">
            <h3 className="mb-3 text-sm font-medium text-stone-300">Bình luận nổi bật dưới trailer</h3>
            <Comments section={d.comments} trailer={d.trailer} error={d.errors?.comments} retrying={state.retrying} />
            <Foot section={d.comments} source="YouTube (qua Monid)" />
          </Glass>
          <Glass className="p-4 sm:p-5">
            <h3 className="mb-3 text-sm font-medium text-stone-300">Thảo luận trên Reddit</h3>
            <Reddit section={d.reddit} error={d.errors?.reddit} retrying={state.retrying} />
            <Foot section={d.reddit} source="Reddit (qua Monid)" />
          </Glass>
        </div>
      )}
      <p className="mt-3 text-xs text-stone-500">Nội dung do người dùng YouTube / Reddit viết, hiển thị nguyên văn và không được kiểm duyệt – chỉ mang tính tham khảo.</p>
    </section>
  );
}
