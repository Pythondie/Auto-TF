"use client";

import { useState } from "react";
import { Check, CircleAlert, Loader2, Plus, Trash2, X } from "lucide-react";
import { DEFAULT_SOURCES } from "../../_lib/iptv";
import Tooltip from "../../_ui/Tooltip";

const LIGHT = ["iptv-vn", "iptv-vie", "iptv-movies", "iptv-documentary", "ftv-movies"];

/** Bang chon nguon playlist (nhom theo muc) + them playlist M3U ca nhan. */
export default function SourcePicker({ ch, onClose }) {
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const sections = [];
  for (const s of ch.sources) {
    let sec = sections.find((x) => x.name === s.section);
    if (!sec) sections.push((sec = { name: s.section, items: [] }));
    sec.items.push(s);
  }
  const toggle = (id) => ch.setEnabled((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const toggleSection = (sec, on) => ch.setEnabled((prev) => {
    const ids = sec.items.map((s) => s.id);
    return on ? [...new Set([...prev, ...ids])] : prev.filter((x) => !ids.includes(x));
  });

  function add(e) {
    e.preventDefault();
    setError("");
    try {
      ch.addPlaylist(label, url);
      setLabel("");
      setUrl("");
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 pb-3" role="region" aria-label="Chọn nguồn playlist">
      <div className="flex items-center gap-1.5 text-xs">
        <span className="font-mono text-stone-500">{ch.enabled.size}/{ch.sources.length} nguồn bật</span>
        <span className="flex-1" />
        <button type="button" onClick={() => ch.setEnabled(LIGHT)} className="rounded-full border border-white/[0.07] px-2 py-0.5 text-stone-400 hover:text-stone-100">Gọn nhẹ</button>
        <button type="button" onClick={() => ch.setEnabled([...DEFAULT_SOURCES, ...ch.playlists.map((p) => p.id)])} className="rounded-full border border-white/[0.07] px-2 py-0.5 text-stone-400 hover:text-stone-100">Bật hết</button>
        <button type="button" onClick={onClose} aria-label="Đóng bảng nguồn" className="grid size-6 place-items-center rounded-full text-stone-500 hover:bg-white/10 hover:text-stone-100">
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </div>

      {sections.map((sec) => {
        const on = sec.items.filter((s) => ch.enabled.has(s.id)).length;
        return (
          <fieldset key={sec.name} className="space-y-1">
            <legend className="flex w-full items-center gap-2 pb-1 text-xs uppercase tracking-[0.18em] text-stone-500">
              {sec.name}
              <button type="button" onClick={() => toggleSection(sec, on < sec.items.length)} className="normal-case tracking-normal text-stone-500 hover:text-stone-300">
                {on < sec.items.length ? "bật cả nhóm" : "tắt cả nhóm"}
              </button>
            </legend>
            <div className="grid grid-cols-2 gap-1">
              {sec.items.map((s) => {
                const r = ch.reports[s.id];
                const checked = ch.enabled.has(s.id);
                return (
                  <Tooltip key={s.id} className="flex w-full"
                    label={r?.tried?.length ? r.tried.join("\n") : r?.mirror ? `${r.mirror}${r.stale ? " · bản cũ" : ""}` : s.mirrors[0]}>
                  <label className={`flex w-full cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs transition-colors pointer-coarse:min-h-11 ${checked ? "border-white/[0.1] bg-white/[0.05] text-stone-200" : "border-transparent text-stone-500 hover:bg-white/[0.03]"}`}>
                    <input type="checkbox" checked={checked} onChange={() => toggle(s.id)} className="accent-blood-600" data-source={s.id} />
                    <span className="min-w-0 flex-1 truncate">{s.label}</span>
                    {r?.pending && <Loader2 className="size-3 shrink-0 animate-spin text-stone-500" aria-label="đang tải" />}
                    {r && !r.pending && r.ok && <span className="shrink-0 font-mono text-xs text-emerald-500/80">{r.count}</span>}
                    {r && !r.pending && !r.ok && <CircleAlert className="size-3 shrink-0 text-blood-500" aria-label="lỗi" />}
                    {s.custom && (
                      <button type="button" onClick={(e) => { e.preventDefault(); ch.removePlaylist(s.id); }} aria-label={`Xóa playlist ${s.label}`} className="shrink-0 text-stone-500 hover:text-red-400">
                        <Trash2 className="size-3" aria-hidden="true" />
                      </button>
                    )}
                  </label>
                  </Tooltip>
                );
              })}
            </div>
          </fieldset>
        );
      })}

      <form onSubmit={add} className="space-y-1.5 rounded-xl border border-white/[0.06] bg-black/20 p-2">
        <p className="text-xs uppercase tracking-[0.18em] text-stone-500">Playlist M3U cá nhân</p>
        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Tên (tùy chọn)" maxLength={40} className="w-full rounded-lg border border-white/[0.07] bg-black/30 px-2 py-1.5 text-xs text-stone-200 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] placeholder:text-stone-500 focus:border-white/20" />
        <div className="flex gap-1.5">
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…/playlist.m3u" spellCheck={false} className="min-w-0 flex-1 rounded-lg border border-white/[0.07] bg-black/30 px-2 py-1.5 font-mono text-xs text-stone-200 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] placeholder:font-sans placeholder:text-stone-500 focus:border-white/20" />
          <button type="submit" disabled={!url.trim()} className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.05] px-2 text-xs text-stone-300 hover:bg-white/[0.1] disabled:opacity-40">
            <Plus className="size-3.5" aria-hidden="true" /> Thêm
          </button>
        </div>
        <p className="text-xs text-stone-500">Trình duyệt tải thẳng (cần CORS). Lưu trên máy này, không gửi lên server.</p>
        {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
      </form>

      {ch.progress.total > 0 && (
        <p className="flex items-center gap-1.5 font-mono text-xs text-stone-500">
          <Check className="size-3" aria-hidden="true" /> {ch.progress.done}/{ch.progress.total} nguồn đã tải
          {ch.progress.failed > 0 && <span className="text-blood-500"> · {ch.progress.failed} lỗi</span>}
          {ch.duplicates > 0 && <span> · gộp {ch.duplicates} link trùng</span>}
        </p>
      )}
    </div>
  );
}
