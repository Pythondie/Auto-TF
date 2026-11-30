"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bookmark, CheckCircle2, CloudOff, CloudUpload, Database, Download, Film, History, Loader2, RefreshCw, TriangleAlert, Upload, Users, WifiOff,
} from "lucide-react";
import { exportVault, importVault, loadVault, pushLocalToCloud, refreshShared, syncVault, useTable, useVaultStatus } from "../_lib/vault";
import { fadeVariants } from "../_components/motion";
import { useDesktop } from "../_desktop/DesktopContext";
import Button from "../_ui/Button";
import { LoadingRegion, Skeleton } from "../_ui/Skeleton";
import { EmptyState } from "../_ui/States";

function Stat({ icon: Icon, label, value }) {
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3">
      <Icon className="size-4 text-stone-500" aria-hidden="true" />
      <p className="mt-2 font-mono text-2xl text-stone-100">{value}</p>
      <p className="text-xs text-stone-500">{label}</p>
    </div>
  );
}

function timeAgo(ts) {
  if (!ts) return "chưa bao giờ";
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return "vừa xong";
  if (s < 3600) return `${Math.round(s / 60)} phút trước`;
  if (s < 86400) return `${Math.round(s / 3600)} giờ trước`;
  return new Date(ts).toLocaleString("vi-VN");
}

/** Kho du lieu: trang thai dong bo Turso + sao luu / khoi phuc JSON thu cong. */
export default function Vault() {
  const status = useVaultStatus();
  const media = useTable("media_items");
  const bookmarks = useTable("browser_bookmarks");
  const history = useTable("tool_history");
  const fileRef = useRef(null);
  useEffect(() => { loadVault(); }, []); // Desktop thuong da nap luc ranh; goi lai an toan (idempotent) phong khi lan do loi mang
  const [msg, setMsg] = useState(null); // { ok, text }

  const count = (kind) => media.filter((m) => m.kind === kind).length;
  const scans = history.filter((h) => h.tool === "osint").slice(0, 8);
  const { openApp } = useDesktop();
  const isEmpty = status.loaded && media.length + bookmarks.length + history.length === 0;
  const resync = () => (status.authed ? syncVault() : refreshShared({ force: true }));

  function download() {
    const blob = new Blob([JSON.stringify(exportVault(), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tocvinhuni-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMsg({ ok: true, text: "Đã xuất file sao lưu JSON" });
  }

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return setMsg({ ok: false, text: "File quá lớn (tối đa 2 MB)" });
    try {
      const { added, skipped, limited } = importVault(await file.text());
      setMsg({ ok: true, text: `Đã nhập ${added} bản ghi${skipped ? ` · bỏ qua ${skipped} bản ghi lỗi` : ""}${limited ? ` · ${limited} bản ghi vượt giới hạn gói miễn phí (nâng cấp VIP tại /pricing)` : ""}${status.authed && status.configured !== false ? " · đang đồng bộ lên Turso" : " · chỉ trên trình duyệt này"}` });
    } catch (err) {
      setMsg({ ok: false, text: err.message || "Không đọc được file" });
    }
  }

  let mode;
  if (!status.online) mode = { icon: WifiOff, tone: "text-accent-300", text: "Ngoại tuyến – dùng dữ liệu đã lưu trên máy, thay đổi sẽ đồng bộ khi có mạng" };
  else if (!status.authed) mode = { icon: Users, tone: "text-stone-400", text: `Chế độ khách – dữ liệu bạn thêm chỉ lưu trên trình duyệt này · ${status.sharedCount} kênh / phim dùng chung (chỉ đọc)${status.error ? ` · ${status.error}` : ""}` };
  else if (status.configured === false) mode = { icon: CloudOff, tone: "text-accent-300", text: "Server chưa cấu hình Turso – chạy chế độ chỉ lưu cục bộ" };
  else if (status.error) mode = { icon: TriangleAlert, tone: "text-red-400", text: status.error };
  else if (status.syncing) mode = { icon: Loader2, tone: "text-stone-300", text: "Đang đồng bộ…", spin: true };
  else mode = { icon: CheckCircle2, tone: "text-emerald-400", text: `Đã đồng bộ Turso · ${timeAgo(status.lastSync)}` };

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl border border-white/[0.08] bg-white/[0.04]">
          <Database className="size-5 text-emerald-300/80" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-display text-2xl font-semibold text-stone-100">Kho dữ liệu</p>
          <p className="text-xs text-stone-500">{status.authed ? "Admin · lưu ngay trên máy, đồng bộ Turso khi bạn thêm / xóa / lưu." : "Khách · dữ liệu của bạn ở lại trình duyệt này; chỉ admin (OTP Telegram) mới ghi được lên Turso."}</p>
        </div>
      </div>

      <p role="status" className={`flex items-start gap-2 rounded-xl border border-white/[0.07] bg-black/30 p-3 text-xs ${mode.tone}`}>
        <mode.icon className={`mt-0.5 size-3.5 shrink-0 ${mode.spin ? "animate-spin" : ""}`} aria-hidden="true" />
        <span className="min-w-0 flex-1">{mode.text}</span>
        {status.pending > 0 && <span className="shrink-0 font-mono text-xs text-stone-500">{status.pending} chờ gửi</span>}
      </p>

      {status.online && status.error && (
        <Button variant="secondary" size="sm" icon={RefreshCw} busy={status.syncing} onClick={resync} className="-mt-2 self-start">Thử đồng bộ lại</Button>
      )}

      {!status.loaded ? (
        <LoadingRegion label="Đang mở kho dữ liệu…" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-[68px]" rounded="rounded-xl" />)}
        </LoadingRegion>
      ) : isEmpty ? (
        <EmptyState
          compact
          icon={Database}
          className="rounded-panel border border-dashed border-white/[0.08]"
          title="Hầm lưu trữ còn trống trơn"
          description="Lưu kênh, phim hay dấu trang ở Rạp phim / Trình duyệt – hoặc nhập lại một file sao lưu JSON."
          action={<Button size="sm" variant="primary" icon={Film} onClick={() => openApp("cinema")}>Mở Rạp phim</Button>}
          secondary={<Button size="sm" variant="ghost" icon={Upload} onClick={() => fileRef.current?.click()}>Nhập JSON</Button>}
        />
      ) : (
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Stat icon={Film} label="Kênh & phim" value={count("channel") + count("movie")} />
        <Stat icon={Film} label="Tập phim (Rạp)" value={count("episode")} />
        <Stat icon={Film} label="Video ngắn" value={count("short")} />
        <Stat icon={Bookmark} label="Dấu trang" value={bookmarks.length} />
        <Stat icon={History} label="Lịch sử công cụ" value={history.length} />
      </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={download} className="inline-flex items-center gap-1.5 rounded-control border-t border-rose-100/25 bg-gradient-to-b from-blood-600 to-blood-900 px-4 py-2 text-xs font-semibold text-rose-50 shadow-[0_0_16px_-6px_color-mix(in_srgb,var(--color-blood-600)_80%,transparent)]">
          <Download className="size-3.5" aria-hidden="true" /> Xuất JSON
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-xs text-stone-200 hover:bg-white/[0.08]">
          <Upload className="size-3.5" aria-hidden="true" /> Nhập JSON
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" onChange={onFile} className="hidden" aria-label="Chọn file sao lưu" />
        {status.authed && status.localCount > 0 && (
          <button
            type="button"
            onClick={() => {
              try {
                setMsg({ ok: true, text: `Đã đưa ${pushLocalToCloud()} mục lưu lúc là khách lên Turso` });
              } catch (err) {
                setMsg({ ok: false, text: err.message });
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-accent-400/30 px-4 py-2 text-xs text-accent-300 hover:bg-accent-400/10"
          >
            <CloudUpload className="size-3.5" aria-hidden="true" /> Đưa {status.localCount} mục cục bộ lên Turso
          </button>
        )}
        <button
          type="button"
          onClick={resync}
          disabled={status.syncing || !status.online}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-4 py-2 text-xs text-stone-300 hover:bg-white/[0.06] disabled:opacity-40"
        >
          <RefreshCw className={`size-3.5 ${status.syncing ? "animate-spin" : ""}`} aria-hidden="true" /> {status.authed ? "Đồng bộ ngay" : "Tải lại danh sách chung"}
        </button>
      </div>

      <AnimatePresence>
        {msg && (
          <motion.p key={msg.text} variants={fadeVariants} initial="hidden" animate="show" exit="exit" role="alert" className={`text-xs ${msg.ok ? "text-emerald-400" : "text-red-400"}`}>
            {msg.text}
          </motion.p>
        )}
      </AnimatePresence>

      {scans.length > 0 && (
        <section>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-stone-500">Lượt quét OSINT gần đây</p>
          <ul className="space-y-1">
            {scans.map((h) => (
              <li key={h.id} className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
                <p className="flex items-center justify-between gap-2 text-xs">
                  <span className={`truncate font-mono ${h.meta?.ok === false ? "text-red-300" : "text-stone-200"}`}>{h.input}</span>
                  <span className="shrink-0 text-xs text-stone-500">{timeAgo(h.created_at)}</span>
                </p>
                {h.output && <p className="truncate text-xs text-stone-500">{h.output}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="mt-auto text-xs leading-relaxed text-stone-500">
        Nhập file sẽ gộp theo id (bản ghi trùng id được ghi đè). Lịch sử OSINT từ bot Telegram cũng hiện ở đây khi server có Turso.
      </p>
    </div>
  );
}
