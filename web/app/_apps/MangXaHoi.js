"use client";

// Tien ich TikTok + Instagram: Tai khoan (ho so + bai / video / reels) · Link bai (so lieu + binh luan + loi thoai TikTok)
// · Tim video TikTok theo tu khoa. Goi /api/social (Monid mien phi, cache 6 gio / tai khoan / link / tu khoa).
// Nguon cham (Instagram ~10-40 s): server tra 202 { pending, job } -> hoi lai toi khi xong (pollUntil).
// Server chua cau hinh Monid -> GET /api/social bao enabled=false -> hien thong bao, khong goi gi them.
// Chi hien so lieu that tu nguon (thieu -> khong hien), khong hien anh (link CDN co chu ky, het han).
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AtSign, BadgeCheck, Copy, ExternalLink, Link2, Lock, MessageCircle, Search, Sparkles } from "lucide-react";
import { api } from "../_lib/api";
import { pollUntil } from "../_lib/poll";
import { useStoredState } from "../_lib/storage";
import Button from "../_ui/Button";
import { toast } from "../_ui/toast";
import { INPUT, Panel, Segmented } from "./huyen-ui";

const TABS = [
  { id: "account", label: "Tài khoản", icon: AtSign },
  { id: "post", label: "Link bài", icon: Link2 },
  { id: "search", label: "Tìm TikTok", icon: Search },
];
const PLATFORMS = [{ id: "tiktok", label: "TikTok" }, { id: "instagram", label: "Instagram" }];
const SORTS = [{ id: "relevance", label: "Liên quan" }, { id: "most-liked", label: "Nhiều tim" }, { id: "date-posted", label: "Mới nhất" }];
const NAME = { tiktok: "TikTok", instagram: "Instagram" };
const MEDIA = { video: "Video", image: "Ảnh", carousel: "Nhiều ảnh" };

const NUM = new Intl.NumberFormat("vi-VN", { notation: "compact", maximumFractionDigits: 1 });
const fmt = (n) => (typeof n === "number" ? NUM.format(n) : null);
const TIME = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", timeZone: "Asia/Ho_Chi_Minh" });

function ago(iso) {
  if (!iso) return null;
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} phút trước`;
  if (s < 86400) return `${Math.round(s / 3600)} giờ trước`;
  if (s < 30 * 86400) return `${Math.round(s / 86400)} ngày trước`;
  if (s < 365 * 86400) return `${Math.round(s / (30 * 86400))} tháng trước`;
  return `${Math.round(s / (365 * 86400))} năm trước`;
}

function duration(sec) {
  if (!sec) return null;
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Đã sao chép");
  } catch {
    toast.error("Không sao chép được");
  }
}

const IDLE = { status: "idle", data: null, error: "", slow: 0 };

/** POST /api/social -> ket qua (hoi lai khi pending). Moi lan chay moi huy lan truoc. */
function useSocial() {
  const [state, setState] = useState(IDLE);
  const ctrl = useRef(null);
  useEffect(() => () => ctrl.current?.abort(), []);
  const run = useCallback(async (payload) => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    const started = Date.now();
    setState({ ...IDLE, status: "loading" });
    try {
      const first = await api("/api/social", { method: "POST", body: JSON.stringify(payload), signal: c.signal });
      let res = first;
      if (first.pending) {
        const out = await pollUntil((signal) => api(`/api/social?job=${encodeURIComponent(first.job)}`, { signal }), {
          signal: c.signal,
          maxMs: 140_000,
          isPending: (d) => d.pending === true,
          onUpdate: (d) => d.pending && setState({ ...IDLE, status: "loading", slow: Math.round((Date.now() - started) / 1000) }),
        });
        if (out.timedOut) throw new Error("Nguồn đang phản hồi rất chậm – bấm thử lại sau ít phút (không tốn thêm lượt).");
        res = out.data;
      }
      setState({ ...IDLE, status: "done", data: res.data });
    } catch (err) {
      if (err?.name === "AbortError") return;
      setState({ ...IDLE, status: "error", error: err?.message || "Chưa lấy được dữ liệu" });
    }
  }, []);
  const reset = useCallback(() => { ctrl.current?.abort(); setState(IDLE); }, []);
  return [state, run, reset];
}

function Status({ state, what }) {
  if (state.status === "loading") {
    return (
      <p role="status" className="px-1 text-xs text-stone-400">
        {state.slow > 0 ? `Đang lấy ${what} – nguồn phản hồi chậm (${state.slow} giây, thường dưới 1 phút)…` : `Đang lấy ${what}…`}
      </p>
    );
  }
  if (state.status === "error") return <p role="alert" className="px-1 text-xs text-rose-300">{state.error}</p>;
  return null;
}

function Source({ platform, at }) {
  if (!at) return null;
  return (
    <p className="px-1 text-[11px] text-stone-500">
      Nguồn: dữ liệu công khai trên {NAME[platform] || "TikTok / Instagram"} · lấy lúc {TIME.format(new Date(at))} (lưu tạm 6 giờ).
    </p>
  );
}

function Stat({ label, value }) {
  if (value === null || value === undefined) return null;
  return (
    <div className="min-w-0 rounded-xl border border-white/[0.06] bg-black/25 px-3 py-2">
      <dd className="font-mono text-base text-stone-100">{value}</dd>
      <dt className="text-[11px] text-stone-500">{label}</dt>
    </div>
  );
}

function Profile({ p }) {
  const initial = (p.name || p.handle).trim().charAt(0).toUpperCase();
  return (
    <Panel>
      <div className="flex min-w-0 items-start gap-3">
        <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.06] font-heading text-xl text-stone-100">{initial}</span>
        <div className="min-w-0 flex-1">
          <h3 className="flex min-w-0 items-center gap-1.5 text-base font-medium text-stone-50">
            <span className="truncate">{p.name || `@${p.handle}`}</span>
            {p.verified && <BadgeCheck className="size-4 shrink-0 text-sky-300" aria-label="Đã xác minh" />}
            {p.private && <Lock className="size-3.5 shrink-0 text-stone-400" aria-label="Riêng tư" />}
          </h3>
          <p className="truncate text-xs text-stone-400">@{p.handle} · {NAME[p.platform]}</p>
        </div>
        <a href={p.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/10 px-2.5 py-1 text-xs text-stone-300 hover:text-white">
          Mở <ExternalLink className="size-3" aria-hidden="true" />
        </a>
      </div>
      {p.bio && <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-stone-300">{p.bio}</p>}
      {p.website && (
        <a href={p.website} target="_blank" rel="noopener noreferrer nofollow ugc" className="mt-1 block truncate text-xs text-accent-300 hover:underline">{p.website.replace(/^https?:\/\//, "")}</a>
      )}
      <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Người theo dõi" value={fmt(p.followers)} />
        <Stat label="Đang theo dõi" value={fmt(p.following)} />
        <Stat label={p.platform === "tiktok" ? "Video" : "Bài đăng"} value={fmt(p.posts)} />
        <Stat label="Lượt thích" value={fmt(p.likes)} />
      </dl>
      {p.private && <p className="mt-2 text-xs text-stone-400">Tài khoản riêng tư – chỉ xem được thông tin hồ sơ.</p>}
    </Panel>
  );
}

function PostCard({ post, owner, onOpen }) {
  const meta = [
    post.media && post.platform === "instagram" ? MEDIA[post.media] : null,
    duration(post.durationSeconds),
    ago(post.postedAt),
  ].filter(Boolean).join(" · ");
  const nums = [
    ["lượt xem", fmt(post.views)],
    ["tim", fmt(post.likes)],
    ["bình luận", fmt(post.comments)],
    ["chia sẻ", fmt(post.shares)],
  ].filter(([, v]) => v);
  const other = owner && post.author && post.author !== owner;
  return (
    <li className="flex min-w-0 flex-col rounded-xl border border-white/[0.07] bg-black/25 p-3">
      {(other || (!owner && post.author)) && (
        <p className="mb-1 truncate text-[11px] text-stone-500">{other ? "Đăng cùng / đăng lại từ " : ""}@{post.author}{post.authorName && !other ? ` · ${post.authorName}` : ""}</p>
      )}
      <p className="line-clamp-4 whitespace-pre-wrap text-sm leading-relaxed text-stone-100">{post.text || <span className="text-stone-500">(Không có mô tả)</span>}</p>
      {nums.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-xs text-stone-300">
          {nums.map(([k, v]) => <span key={k}>{v} <span className="font-sans text-stone-500">{k}</span></span>)}
        </p>
      )}
      <div className="mt-auto flex items-center justify-between gap-2 pt-2">
        <span className="truncate text-[11px] text-stone-500">{meta}</span>
        <span className="flex shrink-0 gap-1">
          {onOpen && <Button size="sm" variant="ghost" icon={MessageCircle} onClick={() => onOpen(post.url)}>Bình luận</Button>}
          <a href={post.url} target="_blank" rel="noopener noreferrer nofollow" aria-label={`Mở bài trên ${NAME[post.platform]}`} className="inline-grid size-8 place-items-center rounded-full text-stone-400 hover:bg-white/[0.06] hover:text-white">
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
        </span>
      </div>
    </li>
  );
}

function PostGrid({ posts, owner, onOpen, empty }) {
  if (!posts?.length) return <p className="px-1 text-sm text-stone-400">{empty}</p>;
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {posts.map((p) => <PostCard key={p.url} post={p} owner={owner} onOpen={onOpen} />)}
    </ul>
  );
}

function Field({ id, label, value, onChange, placeholder, button, busy, inputMode = "text" }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-xs text-stone-400">{label}</label>
      <div className="flex min-w-0 gap-2">
        <input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} inputMode={inputMode} autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={300} className={`${INPUT} min-w-0 flex-1`} />
        <Button type="submit" size="sm" variant="primary" busy={busy} disabled={!value.trim()}>{button}</Button>
      </div>
    </div>
  );
}

function AccountTab({ onOpenPost, initial }) {
  const [storedPlatform, setPlatform] = useStoredState("social.platform", "tiktok");
  // Link /mang-xa-hoi?tiktok=ten (vd. tu nut "Xem ẩn danh" cua tien ich): dien san + tra luon 1 lan
  const [override, setOverride] = useState(initial ? initial.platform : null);
  const platform = override || storedPlatform;
  const [value, setValue] = useState(initial ? `@${initial.value}` : "");
  const [state, run, reset] = useSocial();
  const autoRan = useRef(false);
  useEffect(() => {
    if (!initial || autoRan.current) return;
    autoRan.current = true;
    run({ action: "account", platform: initial.platform, value: initial.value });
  }, [initial, run]);
  const [reels, runReels, resetReels] = useSocial();
  const [view, setView] = useState("posts");
  const submit = (e) => {
    e.preventDefault();
    if (!value.trim() || state.status === "loading") return;
    setView("posts");
    resetReels();
    run({ action: "account", platform, value: value.trim() });
  };
  const d = state.data;
  const showReels = (v) => {
    setView(v);
    if (v === "reels" && reels.status === "idle" && d) runReels({ action: "reels", platform: "instagram", value: d.profile.handle });
  };
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <Panel>
        <form onSubmit={submit} className="flex min-w-0 flex-col gap-2">
          <Segmented label="Nền tảng" value={platform} onChange={(v) => { setOverride(null); setPlatform(v); reset(); resetReels(); }} options={PLATFORMS} />
          <Field id="social-account" label={`Tên tài khoản ${NAME[platform] || ""} hoặc link trang cá nhân`} value={value} onChange={setValue} placeholder={platform === "instagram" ? "VD: @netflix" : "VD: @nasa"} button="Xem" busy={state.status === "loading"} />
        </form>
      </Panel>
      <Status state={state} what="hồ sơ và bài đăng" />
      {d && (
        <>
          <Profile p={d.profile} />
          {d.platform === "instagram" && !d.profile.private && (
            <Segmented label="Hiển thị" value={view} onChange={showReels} options={[{ id: "posts", label: "Bài đăng" }, { id: "reels", label: "Reels" }]} />
          )}
          {view === "posts" ? (
            <PostGrid posts={d.posts} owner={d.profile.handle} onOpen={onOpenPost} empty={d.profile.private ? "Tài khoản riêng tư – không xem được bài đăng." : "Chưa thấy bài đăng công khai nào."} />
          ) : (
            <>
              <Status state={reels} what="Reels" />
              {reels.data && <PostGrid posts={reels.data.posts} owner={d.profile.handle} onOpen={onOpenPost} empty="Tài khoản này chưa có Reels công khai." />}
            </>
          )}
          <Source platform={d.platform} at={view === "reels" && reels.data ? reels.data.fetchedAt : d.fetchedAt} />
        </>
      )}
    </div>
  );
}

function PostTab({ initial }) {
  const [value, setValue] = useState(initial || "");
  const [state, run] = useSocial();
  const [tr, runTr, resetTr] = useSocial();
  const go = useCallback((url) => {
    resetTr();
    run({ action: "post", value: url });
  }, [run, resetTr]);
  // Bam "Bình luận" o tab Tai khoan / Tim -> tab duoc tao lai (key moi) voi link do -> chay ngay
  useEffect(() => {
    if (initial) go(initial);
  }, [initial, go]);
  const submit = (e) => {
    e.preventDefault();
    if (!value.trim() || state.status === "loading") return;
    go(value.trim());
  };
  const d = state.data;
  const p = d?.post;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <Panel>
        <form onSubmit={submit}>
          <Field id="social-post" label="Link bài TikTok hoặc Instagram (bài viết / Reel)" value={value} onChange={setValue} placeholder="Dán link bài…" button="Phân tích" busy={state.status === "loading"} inputMode="url" />
        </form>
      </Panel>
      <Status state={state} what="số liệu và bình luận" />
      {d && (
        <>
          <Panel title={`Bài ${NAME[d.platform]}`} action={<a href={d.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-xs text-stone-400 hover:text-white">Mở bài <ExternalLink className="size-3" aria-hidden="true" /></a>}>
            {p ? (
              <>
                {p.author && <p className="text-xs text-stone-400">@{p.author}{p.authorName ? ` · ${p.authorName}` : ""}{p.postedAt ? ` · ${ago(p.postedAt)}` : ""}</p>}
                {p.text && <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-stone-100">{p.text}</p>}
                <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <Stat label="Lượt xem" value={fmt(p.views)} />
                  <Stat label="Lượt tim" value={fmt(p.likes)} />
                  <Stat label="Bình luận" value={fmt(p.comments)} />
                  <Stat label="Chia sẻ" value={fmt(p.shares)} />
                </dl>
                {p.views > 0 && p.likes !== null && (
                  <p className="mt-2 text-xs text-stone-400">Tỷ lệ tương tác (tim + bình luận + chia sẻ / lượt xem): <span className="font-mono text-stone-200">{(((p.likes + (p.comments ?? 0) + (p.shares ?? 0)) / p.views) * 100).toFixed(1)}%</span></p>
                )}
                {p.hashtags.length > 0 && <p className="mt-2 flex flex-wrap gap-1.5">{p.hashtags.map((t) => <span key={t} className="rounded-full border border-white/10 px-2 py-0.5 text-[11px] text-stone-300">#{t}</span>)}</p>}
              </>
            ) : (
              <p className="text-sm text-stone-400">{d.platform === "instagram" ? "Instagram chưa có nguồn miễn phí cho số liệu một bài lẻ – xem số liệu trong tab Tài khoản; bên dưới là bình luận." : "Chưa lấy được số liệu của bài này."}</p>
            )}
          </Panel>

          {d.platform === "tiktok" && (
            <Panel title="Lời thoại video">
              {tr.status === "done" && tr.data ? (
                <>
                  <p className="max-h-64 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-stone-100">{tr.data.text}</p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-stone-500">{tr.data.text.length.toLocaleString("vi-VN")} ký tự{tr.data.language ? ` · ngôn ngữ ${tr.data.language}` : ""}</span>
                    <Button size="sm" variant="ghost" icon={Copy} onClick={() => copy(tr.data.text)}>Sao chép</Button>
                  </div>
                </>
              ) : (
                <>
                  <Button size="sm" variant="secondary" icon={Sparkles} busy={tr.status === "loading"} onClick={() => runTr({ action: "transcript", value: d.url })}>Lấy lời thoại</Button>
                  <div className="mt-2"><Status state={tr} what="lời thoại" /></div>
                </>
              )}
            </Panel>
          )}

          <Panel title={`Bình luận nổi bật (${d.comments.length})`}>
            {d.comments.length ? (
              <ul className="divide-y divide-white/[0.05]">
                {d.comments.map((c) => (
                  <li key={c.id} className="py-2 first:pt-0 last:pb-0">
                    <p className="text-xs text-stone-400">@{c.author || "ẩn danh"}{c.postedAt ? ` · ${ago(c.postedAt)}` : ""}</p>
                    <p className="mt-0.5 whitespace-pre-wrap text-sm leading-relaxed text-stone-100">{c.text}</p>
                    {(c.likes !== null || c.replies) && (
                      <p className="mt-0.5 font-mono text-[11px] text-stone-500">{[c.likes !== null ? `${fmt(c.likes)} tim` : null, c.replies ? `${fmt(c.replies)} trả lời` : null].filter(Boolean).join(" · ")}</p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-stone-400">Chưa có bình luận công khai (hoặc bài đã tắt bình luận).</p>
            )}
          </Panel>
          <Source platform={d.platform} at={d.fetchedAt} />
        </>
      )}
    </div>
  );
}

function SearchTab({ onOpenPost }) {
  const [value, setValue] = useState("");
  const [sort, setSort] = useStoredState("social.sort", "relevance");
  const [state, run] = useSocial();
  const submit = (e) => {
    e.preventDefault();
    if (!value.trim() || state.status === "loading") return;
    run({ action: "search", value: value.trim(), sort });
  };
  const d = state.data;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <Panel>
        <form onSubmit={submit} className="flex min-w-0 flex-col gap-2">
          <Field id="social-search" label="Từ khóa tìm video TikTok" value={value} onChange={setValue} placeholder="VD: review điện thoại, công thức nấu ăn…" button="Tìm" busy={state.status === "loading"} />
          <Segmented label="Sắp xếp" value={sort} onChange={setSort} options={SORTS} />
        </form>
      </Panel>
      <Status state={state} what="video" />
      {d && (
        <>
          <PostGrid posts={d.posts} onOpen={onOpenPost} empty={`Không tìm thấy video nào cho “${d.query}”.`} />
          <Source platform="tiktok" at={d.fetchedAt} />
        </>
      )}
    </div>
  );
}

/** initialAccount: { platform: "tiktok" | "instagram", value: "ten" } – chi trang /mang-xa-hoi truyen (tu ?tiktok= / ?instagram=). */
export default function MangXaHoi({ initialAccount = null }) {
  const [storedTab, setStoredTab] = useStoredState("social.tab", "account");
  const [tabTouched, setTabTouched] = useState(false);
  const tab = initialAccount && !tabTouched ? "account" : storedTab;
  const setTab = useCallback((v) => { setTabTouched(true); setStoredTab(v); }, [setStoredTab]);
  const [enabled, setEnabled] = useState(null);
  const [openReq, setOpenReq] = useState({ url: "", n: 0 });
  useEffect(() => {
    let alive = true;
    api("/api/social").then((d) => alive && setEnabled(d.enabled === true)).catch(() => alive && setEnabled(true));
    return () => { alive = false; };
  }, []);
  const mode = TABS.some((t) => t.id === tab) ? tab : "account";
  const openPost = useCallback((url) => {
    setOpenReq((r) => ({ url, n: r.n + 1 }));
    setTab("post");
  }, [setTab]);

  return (
    <div className="flex h-full flex-col" data-testid="social-app">
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-3 py-2">
        <Segmented label="Công cụ" value={mode} onChange={setTab} options={TABS} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-3">
        {enabled === false ? (
          <Panel>
            <p className="text-sm text-stone-300">Tiện ích TikTok · Instagram chưa được bật trên máy chủ này.</p>
          </Panel>
        ) : (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
            {/* Giu ca 3 tab trong cay (an bang hidden) -> chuyen tab khong mat ket qua dang xem */}
            <div hidden={mode !== "account"}><AccountTab onOpenPost={openPost} initial={initialAccount} /></div>
            <div hidden={mode !== "post"}><PostTab key={openReq.n} initial={openReq.url} /></div>
            <div hidden={mode !== "search"}><SearchTab onOpenPost={openPost} /></div>
            <p className="px-1 text-[11px] leading-relaxed text-stone-500">
              Chỉ đọc dữ liệu công khai, không cần đăng nhập. Mỗi người tra được 15 lần mỗi ngày; cùng tài khoản / link trong 6 giờ trả lại kết quả đã lưu.
              Website không liên kết với TikTok hay Instagram.
            </p>
            <p className="px-1 text-[11px] leading-relaxed text-stone-500">
              🕵️ Xem trên đây là ẩn danh (không dùng tài khoản của bạn). Nút “Mở” sang TikTok / Instagram thì có thể tính là bạn xem nếu đang đăng nhập.
              Muốn xem story Instagram / Facebook / TikTok ẩn danh hoặc tải video TikTok không logo:{" "}
              <Link href="/an-danh" prefetch={false} className="text-accent-300 underline-offset-2 hover:underline">tải tiện ích Diejj134</Link>.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
