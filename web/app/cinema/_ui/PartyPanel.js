"use client";

// Phong xem phim chung (Watch Party) tren /cinema/[id]:
//  - VIP / admin: "Tao phong xem chung" -> link moi ban be (?v=<nguon>&party=<ma phong>).
//  - Nguoi duoc moi: chi can dang nhap Telegram (khong can VIP) -> trinh phat tu dong bo theo chu phong.
// Dong bo vi tri phat nam trong <UniversalPlayer party={...} /> (5 giay / lan qua /api/watch-party).
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, Crown, Loader2, Lock, LogOut, Users, X } from "lucide-react";
import { api } from "../../_lib/api";
import { analyzeUrl } from "../../_lib/universal";
import { Glass } from "./ui";
import Tooltip from "../../_ui/Tooltip";

const ROOM_RE = /^[A-Z2-9]{8}$/;

function setParam(k, v) {
  const url = new URL(window.location.href);
  if (v) url.searchParams.set(k, v);
  else url.searchParams.delete(k);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}`);
}

/** Trang thai phong: { room, note, busy, create(item), leave(), ended(msg), dismiss() }. */
export function usePartyRoom({ mediaId, onJoin }) {
  const [room, setRoom] = useState(null);
  const [note, setNote] = useState(null); // { tone: "error" | "info", text, href? }
  const [busy, setBusy] = useState(false);
  const joinRef = useRef(onJoin);
  joinRef.current = onJoin;

  // Mo link moi: ?party=XXXXXXXX
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("party");
    if (!code) return undefined;
    if (!ROOM_RE.test(code)) {
      setParam("party", null);
      return undefined;
    }
    let alive = true;
    setBusy(true);
    api(`/api/watch-party?room=${code}`)
      .then(({ room: r }) => {
        if (!alive) return;
        if (r.mediaId !== mediaId) {
          setNote({ tone: "info", text: "Phòng này đang chiếu một phim khác.", href: `/cinema/${r.mediaId}?v=${r.linkId}&party=${r.room}` });
          return;
        }
        setRoom(r);
        joinRef.current?.(r);
      })
      .catch((err) => {
        if (!alive) return;
        setParam("party", null);
        setNote(err.status === 401
          ? { tone: "info", text: "Đăng nhập bằng Telegram để vào phòng xem chung (miễn phí).", href: "/pricing" }
          : { tone: "error", text: err.message || "Không vào được phòng." });
      })
      .finally(() => alive && setBusy(false));
    return () => { alive = false; };
  }, [mediaId]);

  const create = useCallback(async (item) => {
    setBusy(true);
    setNote(null);
    try {
      const { room: r } = await api("/api/watch-party", {
        method: "POST",
        body: JSON.stringify({ action: "create", mediaId, linkId: item.id, title: item.title, currentTime: 0, isPlaying: false }),
      });
      setRoom(r);
      setParam("party", r.room);
    } catch (err) {
      setNote({ tone: "error", text: err.message || "Không tạo được phòng.", href: err.status === 402 ? "/pricing" : undefined });
    } finally {
      setBusy(false);
    }
  }, [mediaId]);

  const leave = useCallback(async () => {
    const r = room;
    setRoom(null);
    setParam("party", null);
    if (r?.isHost) await api("/api/watch-party", { method: "POST", body: JSON.stringify({ action: "close", room: r.room }) }).catch(() => {});
  }, [room]);

  const ended = useCallback((message) => {
    setRoom(null);
    setParam("party", null);
    setNote({ tone: "info", text: message || "Phòng xem chung đã kết thúc." });
  }, []);

  return { room, note, busy, create, leave, ended, dismiss: () => setNote(null) };
}

function CopyLink({ url }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* trinh duyet chan clipboard -> nguoi dung tu boi den */ }
  }
  return (
    <div className="mt-3 flex items-center gap-2">
      <input readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Link mời vào phòng" data-testid="party-link"
        className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-stone-300 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus:border-accent-200/40"
      />
      <button type="button" onClick={copy}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-accent-200/30 bg-accent-300/10 px-3 py-2 text-xs text-accent-100 transition hover:bg-accent-300/20"
      >
        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? "Đã chép" : "Chép link"}
      </button>
    </div>
  );
}

export default function PartyPanel({ party, userRole, mediaId, playing }) {
  const { room, note, busy, create, leave, dismiss } = party;
  const canHost = userRole === "vip" || userRole === "admin";
  const kind = playing ? analyzeUrl(playing.url).type : "empty";
  const syncable = kind === "hls" || kind === "file";

  const noteBox = note && (
    <div role="status" className={`mt-3 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${note.tone === "error" ? "border-rose-300/20 bg-rose-950/40 text-rose-100" : "border-accent-200/20 bg-accent-300/[0.06] text-accent-100"}`}>
      <span className="flex-1">
        {note.text} {note.href && <Link href={note.href} prefetch={false} className="underline decoration-accent-200/50 underline-offset-2">{note.href === "/pricing" ? "Mở trang VIP" : "Mở phòng"}</Link>}
      </span>
      <button type="button" onClick={dismiss} aria-label="Ẩn" className="text-stone-400 hover:text-stone-200"><X className="size-3.5" /></button>
    </div>
  );

  if (room) {
    const link = typeof window === "undefined" ? "" : `${window.location.origin}/cinema/${mediaId}?v=${room.linkId}&party=${room.room}`;
    return (
      <Glass className="p-4" aria-label="Phòng xem chung" data-testid="party-panel">
        <div className="flex flex-wrap items-center gap-3">
          <span className="grid size-9 place-items-center rounded-full border border-accent-200/30 bg-accent-300/10 text-accent-100 shadow-[0_0_22px_-6px_var(--glow-color)]">
            <Users className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-stone-500">Phòng xem chung · {room.room}</p>
            <p className="text-sm text-stone-200">
              {room.isHost ? "Bạn là chủ phòng – mọi người xem theo nhịp phát của bạn." : "Đang xem cùng phòng – chủ phòng điều khiển phát / tua."}
            </p>
          </div>
          <button type="button" onClick={leave}
            className="inline-flex items-center gap-1.5 rounded-control border border-white/10 px-3 py-1.5 text-xs text-stone-300 transition hover:border-rose-300/30 hover:text-rose-100"
          >
            <LogOut className="size-3.5" /> {room.isHost ? "Đóng phòng" : "Rời phòng"}
          </button>
        </div>
        {room.isHost && (
          <>
            <CopyLink url={link} />
            <p className="mt-2 text-xs text-stone-500">Người được mời chỉ cần đăng nhập Telegram (không cần VIP). Phòng tự đóng sau 6 giờ không hoạt động.</p>
          </>
        )}
        {noteBox}
      </Glass>
    );
  }

  if (!playing && !note) return null;
  return (
    <div className="space-y-2">
      {playing && (
        <div className="flex flex-wrap items-center gap-2">
          {canHost ? (
            <Tooltip label={syncable ? "Mời bạn bè xem cùng lúc" : "Nguồn YouTube / Drive không hỗ trợ xem chung"}>
              <button type="button" onClick={() => create(playing)} disabled={busy || !syncable} data-testid="party-create"
                className="inline-flex items-center gap-1.5 rounded-full border border-accent-200/30 bg-gradient-to-b from-accent-300/15 to-accent-300/[0.04] px-4 py-2 text-sm text-accent-100 shadow-[0_0_22px_-8px_var(--glow-color)] transition hover:shadow-[0_0_30px_-6px_var(--glow-color)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Users className="size-4" />} Tạo phòng xem chung
                <span className="ml-1 inline-flex items-center gap-0.5 rounded-full border border-accent-200/30 px-1.5 font-mono text-xs tracking-[0.15em] text-accent-200"><Crown className="size-2.5" />VIP</span>
              </button>
            </Tooltip>
          ) : (
            <Link href="/pricing" prefetch={false} data-testid="party-locked"
              className="inline-flex items-center gap-1.5 rounded-control border border-white/10 bg-white/[0.03] px-4 py-2 text-sm text-stone-400 transition hover:border-accent-200/30 hover:text-accent-100"
            >
              <Lock className="size-3.5" /> Tạo phòng xem chung <span className="text-xs text-accent-200/80">· dành cho VIP</span>
            </Link>
          )}
          {canHost && !syncable && <span className="text-xs text-stone-500">Nguồn YouTube / Drive không hỗ trợ xem chung.</span>}
        </div>
      )}
      {noteBox}
    </div>
  );
}
