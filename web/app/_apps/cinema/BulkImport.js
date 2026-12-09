"use client";

import { useMemo, useState } from "react";
import { CloudUpload, ListVideo, Play, X } from "lucide-react";
import { BULK_MAX_LINES, parseBulk } from "../../_lib/bulk";
import { putItem } from "../../_lib/vault";
import { MAX_OPS, TABLES } from "@/lib/vault-schema";
import Tooltip from "../../_ui/Tooltip";

/**
 * Dan nhieu link -> xem truoc -> (tuy chon) phat thu ca danh sach -> bam "Luu" moi ghi vao media_items
 * (local-first, dong bo Turso theo lo <= 200 thao tac).
 */
export default function BulkImport({ saved, authed, onPlayList, onClose }) {
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const existing = useMemo(() => new Set(saved.map((s) => s.url)), [saved]);
  const parsed = useMemo(() => parseBulk(text, existing), [text, existing]);
  const room = Math.max(0, TABLES.media_items.limit - saved.length);
  const batch = parsed.items.slice(0, Math.min(MAX_OPS, room));

  function save() {
    let ok = 0;
    let firstError = "";
    for (const it of batch) {
      try {
        putItem("media_items", { kind: "movie", title: it.title, url: it.url, meta: { from: "bulk", type: it.kind } });
        ok += 1;
      } catch (err) {
        firstError ||= err.message;
      }
    }
    const left = parsed.items.slice(batch.length);
    setText(left.map((i) => `${i.title} | ${i.url}`).join("\n"));
    setNote(`Đã lưu ${ok} link${authed ? " · đang đồng bộ Turso" : " trên máy này (chế độ khách)"}${left.length ? ` · còn ${left.length} link, bấm Lưu lần nữa` : ""}${firstError ? ` · lỗi: ${firstError}` : ""}`);
  }

  return (
    <div className="space-y-2 border-b border-white/[0.05] px-3 pb-3" role="region" aria-label="Nhập nhiều link">
      <div className="flex items-center gap-1.5">
        <ListVideo className="size-3.5 text-stone-500" aria-hidden="true" />
        <p className="flex-1 text-xs text-stone-400">Mỗi dòng 1 link .m3u8 / .mp4 / YouTube · có thể ghi <span className="font-mono">Tên | link</span> hoặc dán cả file M3U</p>
        <button type="button" onClick={onClose} aria-label="Đóng nhập nhiều link" className="grid size-6 place-items-center rounded-full text-stone-500 hover:bg-white/10 hover:text-stone-100">
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </div>
      <label className="sr-only" htmlFor="cinema-bulk">Danh sách link</label>
      <textarea
        id="cinema-bulk"
        value={text}
        onChange={(e) => { setText(e.target.value); setNote(""); }}
        rows={5}
        spellCheck={false}
        placeholder={"https://example.com/live/index.m3u8\nPhim hay | https://example.com/video.mp4\nhttps://youtu.be/aqz-KE-bpKQ"}
        className="w-full resize-y rounded-lg border border-white/[0.07] bg-black/30 p-2 font-mono text-xs leading-relaxed text-stone-200 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] placeholder:text-stone-500 focus:border-white/20"
      />
      {text.trim() && (
        <p className="font-mono text-xs text-stone-500" data-testid="bulk-summary">
          <span className="text-emerald-500/80">{parsed.items.length} hợp lệ</span>
          {parsed.duplicates > 0 && <span> · {parsed.duplicates} trùng</span>}
          {parsed.invalid.length > 0 && <Tooltip label={parsed.invalid.slice(0, 10).join("\n")}>
            <span className="text-blood-500"> · {parsed.invalid.length} không hợp lệ</span>
          </Tooltip>}
          {parsed.truncated && <span> · chỉ đọc {BULK_MAX_LINES} dòng đầu</span>}
          {parsed.items.length > batch.length && <span> · lưu {batch.length} mỗi lần{room < MAX_OPS ? ` (còn chỗ ${room})` : ""}</span>}
        </p>
      )}
      <div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => onPlayList(parsed.items)} disabled={!parsed.items.length} className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-stone-300 hover:bg-white/[0.08] disabled:opacity-40">
          <Play className="size-3.5" aria-hidden="true" /> Phát thử
        </button>
        <button type="button" onClick={save} disabled={!batch.length} className="inline-flex items-center gap-1 rounded-control border-t border-rose-100/25 bg-gradient-to-b from-blood-600 to-blood-900 px-3 py-1.5 text-xs font-semibold text-rose-50 disabled:opacity-40">
          <CloudUpload className="size-3.5" aria-hidden="true" /> Lưu {batch.length || ""} link
        </button>
      </div>
      {note && <p role="status" className="text-xs text-accent-300/90">{note}</p>}
    </div>
  );
}
