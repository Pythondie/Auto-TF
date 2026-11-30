"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, CloudOff, Eye, EyeOff, Loader2, Plus, Save, ShieldCheck, Trash2, X } from "lucide-react";
import UniversalPlayer from "../../_components/UniversalPlayer";
import { analyzeUrl } from "../../_lib/universal";
import { putItem, removeItem, useVaultStatus } from "../../_lib/vault";
import { FormatChip, Glass } from "./ui";

const EMPTY = { id: null, url: "", label: "", season: "", episode: "", subtitles: [], backups: "" };
const SUB_RE = /^https:\/\/\S+\.(srt|vtt)(?:[?#]\S*)?$/i; // link phu de dan nham vao o video
const inputCls = "w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm text-stone-100 placeholder:text-stone-500 focus:border-accent-200/40 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]";

/** Trang thai dong bo Turso cua kho (admin). */
function SyncState() {
  const s = useVaultStatus();
  if (s.configured === false) return <span className="inline-flex items-center gap-1 text-xs text-accent-200/80"><CloudOff className="size-3.5" /> Turso chưa cấu hình – chỉ lưu trên máy này</span>;
  if (s.error) return <span className="inline-flex items-center gap-1 text-xs text-rose-300"><CloudOff className="size-3.5" /> {s.error}</span>;
  if (s.syncing || s.pending) return <span className="inline-flex items-center gap-1 text-xs text-stone-400"><Loader2 className="size-3.5 animate-spin" /> Đang lưu lên Turso ({s.pending})…</span>;
  return <span className="inline-flex items-center gap-1 text-xs text-emerald-300/90"><CheckCircle2 className="size-3.5" /> Đã đồng bộ Turso</span>;
}

/**
 * Form admin: dan link video (nguon tu quan ly) + phu de -> media_items (kind "episode") -> /api/sync -> Turso.
 * `draft` (tu danh sach tap) dien san mua / tap hoac nap ban ghi de sua.
 */
export default function EpisodeForm({ detail, tmdbId, type, draft, onSaved, onClose }) {
  const [form, setForm] = useState(EMPTY);
  const [preview, setPreview] = useState(false);
  const [msg, setMsg] = useState(null); // { ok, text }
  const info = useMemo(() => analyzeUrl(form.url), [form.url]);

  useEffect(() => {
    if (!draft) return;
    setForm({
      id: draft.id || null,
      url: draft.url || "",
      label: draft.meta?.label || "",
      season: draft.meta?.season ?? "",
      episode: draft.meta?.episode ?? "",
      subtitles: (draft.meta?.subtitles || []).map((s) => ({ ...s })),
      backups: (draft.meta?.sources || []).join("\n"),
    });
    setPreview(Boolean(draft.url));
    setMsg(null);
  }, [draft]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  /** Dan link .srt / .vtt vao o "Link video" -> tu chuyen sang danh sach phu de (SRT tu doi sang WebVTT khi phat). */
  function setUrl(value) {
    const v = value.trim();
    if (SUB_RE.test(v)) {
      setForm((f) => (f.subtitles.some((x) => x.url === v) || f.subtitles.length >= 6 ? { ...f, url: "" } : {
        ...f, url: "", subtitles: [...f.subtitles, { url: v, label: /\.srt/i.test(v) ? "Phụ đề (SRT → VTT)" : "Phụ đề", lang: "vi" }],
      }));
      setMsg({ ok: true, text: `Đã nhận ra link phụ đề .${v.match(SUB_RE)[1].toLowerCase()} – chuyển xuống mục Phụ đề${/\.srt/i.test(v) ? " (tự đổi sang WebVTT khi phát)" : ""}.` });
      return;
    }
    set({ url: value });
  }
  const setSub = (i, patch) => setForm((f) => ({ ...f, subtitles: f.subtitles.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));

  function save(e) {
    e.preventDefault();
    setMsg(null);
    if (info.type === "empty") return setMsg({ ok: false, text: "Hãy dán link video." });
    if (info.type === "unsupported") return setMsg({ ok: false, text: info.reason });
    const show = detail?.title || "";
    const s = form.season === "" ? null : Number(form.season);
    const ep = form.episode === "" ? null : Number(form.episode);
    const tag = type === "tv" ? [s != null && `S${s}`, ep != null && `E${ep}`].filter(Boolean).join("") : ep != null ? `Phần ${ep}` : "";
    try {
      const saved = putItem("media_items", {
        ...(form.id ? { id: form.id } : {}),
        kind: "episode",
        title: [show || tmdbId, tag, form.label.trim()].filter(Boolean).join(" · ").slice(0, 200),
        url: form.url.trim(),
        meta: {
          tmdb: tmdbId,
          season: type === "tv" ? s : null,
          episode: ep,
          label: form.label.trim(),
          subtitles: form.subtitles.filter((x) => x.url.trim()).map((x) => ({ url: x.url.trim(), label: x.label.trim(), lang: (x.lang || "vi").trim() })),
          // Nguon du phong: trinh phat tu chuyen khi nguon chinh loi; bao tri hang ngay tu doi nguon chinh neu chet
          sources: [...new Set(form.backups.split(/\s+/).map((u) => u.trim()).filter((u) => /^https?:\/\//.test(u) && u !== form.url.trim()))].slice(0, 8),
          show,
          poster: detail?.poster || "",
          source: info.type,
        },
      });
      setMsg({ ok: true, text: form.id ? "Đã cập nhật nguồn." : "Đã thêm nguồn – đang lưu lên Turso." });
      setForm((f) => ({ ...EMPTY, season: f.season, episode: f.episode === "" ? "" : String(Number(f.episode) + 1) }));
      setPreview(false);
      onSaved?.(saved);
    } catch (err) {
      setMsg({ ok: false, text: err.message || "Không lưu được" });
    }
  }

  function remove() {
    if (!form.id) return;
    try {
      removeItem("media_items", form.id);
      setMsg({ ok: true, text: "Đã xóa nguồn." });
      setForm(EMPTY);
      setPreview(false);
      onSaved?.(null);
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    }
  }

  return (
    <Glass className="p-4 sm:p-5" aria-labelledby="ep-form-h">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 id="ep-form-h" className="flex items-center gap-2 font-display text-xl text-stone-100">
          <ShieldCheck className="size-5 text-accent-200/80" /> {form.id ? "Sửa nguồn video" : "Thêm nguồn video"}
        </h3>
        <div className="flex items-center gap-3">
          <SyncState />
          {onClose && (
            <button type="button" onClick={onClose} aria-label="Đóng form" className="grid size-8 place-items-center rounded-full text-stone-500 hover:bg-white/10 hover:text-stone-200">
              <X className="size-4" />
            </button>
          )}
        </div>
      </div>

      <form onSubmit={save} className="space-y-3">
        <label className="block">
          <span className="mb-1 block text-xs text-stone-400">Link video (nguồn bạn tự quản lý)</span>
          <div className="relative">
            <input value={form.url} onChange={(e) => setUrl(e.target.value)} inputMode="url" required placeholder="https://… YouTube · Google Drive · .m3u8 · .mp4 · .webm · .mkv"
              className={`${inputCls} pr-28`} name="video-url"
            />
            <span className="absolute right-2 top-1/2 -translate-y-1/2"><FormatChip info={info} /></span>
          </div>
        </label>

        <div className={`grid gap-3 ${type === "tv" ? "sm:grid-cols-[1fr_6rem_6rem]" : "sm:grid-cols-[1fr_7rem]"}`}>
          <label className="block">
            <span className="mb-1 block text-xs text-stone-400">Nhãn (tùy chọn)</span>
            <input value={form.label} onChange={(e) => set({ label: e.target.value })} maxLength={80} placeholder="vd. Vietsub · Server 1" className={inputCls} />
          </label>
          {type === "tv" && (
            <label className="block">
              <span className="mb-1 block text-xs text-stone-400">Mùa</span>
              <input type="number" min={0} max={200} value={form.season} onChange={(e) => set({ season: e.target.value })} className={inputCls} />
            </label>
          )}
          <label className="block">
            <span className="mb-1 block text-xs text-stone-400">{type === "tv" ? "Tập" : "Phần số"}</span>
            <input type="number" min={0} max={5000} value={form.episode} onChange={(e) => set({ episode: e.target.value })} className={inputCls} />
          </label>
        </div>

        <label className="block">
          <span className="mb-1 block text-xs text-stone-400">Link dự phòng (mỗi dòng 1 link, tối đa 8) – tự chuyển khi nguồn chính lỗi</span>
          <textarea value={form.backups} onChange={(e) => set({ backups: e.target.value })} rows={2} spellCheck={false} name="backup-urls"
            placeholder="https://… (.m3u8 / .mp4 / YouTube)" className={`${inputCls} resize-y font-mono text-xs`}
          />
        </label>

        <fieldset className="space-y-2">
          <legend className="mb-1 text-xs text-stone-400">Phụ đề qua link (.vtt hoặc .srt, https, cần CORS) – tùy chọn</legend>
          {form.subtitles.map((s, i) => (
            <div key={i} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1fr_8rem_4.5rem_auto]">
              <input value={s.url} onChange={(e) => setSub(i, { url: e.target.value })} inputMode="url" placeholder="https://…/vi.vtt" aria-label={`Link phụ đề ${i + 1}`} className={`${inputCls} col-span-1`} />
              <input value={s.label} onChange={(e) => setSub(i, { label: e.target.value })} maxLength={40} placeholder="Tiếng Việt" aria-label="Tên phụ đề" className={`${inputCls} hidden sm:block`} />
              <input value={s.lang} onChange={(e) => setSub(i, { lang: e.target.value })} maxLength={12} placeholder="vi" aria-label="Mã ngôn ngữ" className={`${inputCls} hidden sm:block`} />
              <button type="button" aria-label="Bỏ phụ đề" onClick={() => setForm((f) => ({ ...f, subtitles: f.subtitles.filter((_, j) => j !== i) }))}
                className="grid size-10 place-items-center rounded-xl border border-white/10 text-stone-500 hover:border-rose-300/30 hover:text-rose-300"
              >
                <X className="size-4" />
              </button>
            </div>
          ))}
          {form.subtitles.length < 6 && (
            <button type="button" onClick={() => setForm((f) => ({ ...f, subtitles: [...f.subtitles, { url: "", label: "", lang: "vi" }] }))}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-accent-100/80 hover:bg-accent-300/10"
            >
              <Plus className="size-3.5" /> Thêm phụ đề
            </button>
          )}
        </fieldset>

        {msg && <p role="status" className={`rounded-lg border px-3 py-2 text-sm ${msg.ok ? "border-emerald-300/20 bg-emerald-400/[0.06] text-emerald-200" : "border-rose-300/20 bg-rose-400/[0.06] text-rose-200"}`}>{msg.text}</p>}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl border border-accent-100/30 bg-gradient-to-b from-accent-500 to-accent-700 px-4 py-2.5 text-sm font-medium text-accent-950 shadow-[0_0_20px_-6px_color-mix(in_srgb,var(--color-accent-400)_80%,transparent)] transition hover:shadow-[0_0_30px_-4px_color-mix(in_srgb,var(--color-accent-400)_95%,transparent)]"
          >
            <Save className="size-4" /> {form.id ? "Lưu thay đổi" : "Lưu vào Turso"}
          </button>
          <button type="button" onClick={() => setPreview((p) => !p)} disabled={info.type === "empty"}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm text-stone-300 hover:bg-white/[0.08] disabled:opacity-40"
          >
            {preview ? <EyeOff className="size-4" /> : <Eye className="size-4" />} {preview ? "Ẩn xem thử" : "Xem thử"}
          </button>
          {form.id && (
            <>
              <button type="button" onClick={remove}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-200 hover:bg-rose-500/20"
              >
                <Trash2 className="size-4" /> Xóa
              </button>
              <button type="button" onClick={() => { setForm(EMPTY); setPreview(false); setMsg(null); }} className="px-2 text-sm text-stone-500 hover:text-stone-300">Hủy sửa</button>
            </>
          )}
        </div>
      </form>

      {preview && info.type !== "empty" && (
        <UniversalPlayer
          url={form.url.trim()}
          title="Xem thử"
          autoPlay={false}
          userRole="admin"
          subtitles={form.subtitles.filter((x) => /^https:\/\//.test(x.url.trim())).map((x) => ({ url: x.url.trim(), label: x.label || "Phụ đề", lang: x.lang || "vi" }))}
          className="mt-4"
        />
      )}
    </Glass>
  );
}
