"use client";

// AI Viet: Caption mang xa hoi (3 phuong an) · Tom tat · Dich (11 ngon ngu) · Viet lai / sua chinh ta.
// Goi /api/tarot { kind: "write" } (luot rieng 10 / ngay cho khach). Khong luu noi dung tren may chu;
// 20 ket qua gan nhat luu tren may. Ket qua -> sao chep / dua sang Ghi chu.
// Caption / Tom tat: "Lay loi thoai tu video" (YouTube / TikTok qua Monid, mien phi) -> dien san noi dung + cau mo dau.
// Server chua cau hinh Monid -> /api/video-transcript bao enabled=false -> an han khoi nay.
import { useEffect, useRef, useState } from "react";
import { Copy, FileText, Languages, NotebookPen, PenLine, Sparkles, Trash2, Video, WandSparkles } from "lucide-react";
import { api } from "../_lib/api";
import { pollUntil } from "../_lib/poll";
import { useStoredState } from "../_lib/storage";
import Button from "../_ui/Button";
import { toast } from "../_ui/toast";
import { AiStatus, INPUT, Panel, Segmented, TEXTAREA } from "./huyen-ui";
import DonateCta from "../_components/DonateCta";
import WaitlistCta from "../_components/WaitlistCta";

const TABS = [
  { id: "caption", label: "Caption", icon: Sparkles },
  { id: "summary", label: "Tóm tắt", icon: FileText },
  { id: "translate", label: "Dịch", icon: Languages },
  { id: "rewrite", label: "Viết lại", icon: PenLine },
];
const LIMITS = { caption: 1500, summary: 8000, translate: 4000, rewrite: 4000 };
const PLATFORMS = [["facebook", "Facebook"], ["tiktok", "TikTok"], ["instagram", "Instagram"], ["threads", "Threads"], ["shopee", "Shopee"]];
const TONES = [["vui", "Vui vẻ"], ["genz", "Gen Z"], ["sang", "Sang chảnh"], ["chuyennghiep", "Chuyên nghiệp"], ["camxuc", "Cảm xúc"], ["banhang", "Bán hàng"]];
const LANGS = [["en", "Tiếng Anh"], ["vi", "Tiếng Việt"], ["zh", "Tiếng Trung"], ["ko", "Tiếng Hàn"], ["ja", "Tiếng Nhật"], ["th", "Tiếng Thái"], ["fr", "Tiếng Pháp"], ["de", "Tiếng Đức"], ["es", "Tây Ban Nha"], ["ru", "Tiếng Nga"], ["id", "Indonesia"]];
const LENGTHS = [["ngan", "Rất ngắn"], ["vua", "Vừa"], ["chitiet", "Chi tiết"]];
const GOALS = [["haynhat", "Hay hơn"], ["gongon", "Gọn hơn"], ["chuyennghiep", "Chuyên nghiệp"], ["thanthien", "Thân thiện"], ["chinhta", "Sửa chính tả"]];
const PLACEHOLDER = {
  caption: "Mô tả ảnh / sản phẩm / khoảnh khắc… VD: đi Đà Lạt cuối tuần với hội bạn thân, săn mây lúc 5h sáng",
  summary: "Dán bài báo, tài liệu, đoạn chat dài… cần tóm tắt",
  translate: "Nhập đoạn văn cần dịch",
  rewrite: "Dán đoạn văn cần viết lại",
};
const opts = (list) => list.map(([id, label]) => ({ id, label }));

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Đã sao chép");
  } catch {
    toast.error("Không sao chép được");
  }
}

function resultText(r) {
  if (!r) return "";
  if (r.mode === "summary") return [r.tldr, ...(r.items || []).map((x) => `• ${x}`)].filter(Boolean).join("\n");
  if (r.mode === "caption") return (r.items || []).join("\n\n");
  return r.text;
}

const VIDEO_SOURCE = { youtube: "YouTube", tiktok: "TikTok" };

/** Dan link YouTube / TikTok -> lay loi thoai, dien vao o noi dung (cat theo gioi han cua che do) + hien cau mo dau. */
function VideoImport({ onText }) {
  const [url, setUrl] = useState("");
  const [state, setState] = useState({ status: "idle", data: null, error: "" });
  const ctrl = useRef(null);
  useEffect(() => () => ctrl.current?.abort(), []);
  const run = async (e) => {
    e.preventDefault();
    if (!url.trim() || state.status === "loading") return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    const started = Date.now();
    setState({ status: "loading", data: null, error: "" });
    try {
      // POST tra ngay ket qua (video co san trong cache / nguon nhanh) hoac 202 { pending, job } -> hoi lai toi khi xong
      const first = await api("/api/video-transcript", { method: "POST", body: JSON.stringify({ url: url.trim() }), signal: c.signal });
      let res = first;
      if (first.pending) {
        const out = await pollUntil((signal) => api(`/api/video-transcript?job=${encodeURIComponent(first.job)}`, { signal }), {
          signal: c.signal,
          maxMs: 140_000,
          isPending: (d) => d.pending === true,
          onUpdate: (d) => d.pending && setState({ status: "loading", data: null, error: "", slow: Math.round((Date.now() - started) / 1000) }),
        });
        if (out.timedOut) throw new Error("Nguồn đang phản hồi rất chậm – bấm lấy lại sau ít phút (không tốn thêm lượt).");
        res = out.data;
      }
      onText(res.transcript.text);
      setState({ status: "done", data: res.transcript, error: "" });
    } catch (err) {
      if (err?.name === "AbortError") return;
      setState({ status: "error", data: null, error: err.message || "Chưa lấy được lời thoại" });
    }
  };
  const t = state.data;
  return (
    <Panel>
      <form onSubmit={run} className="flex min-w-0 flex-col gap-2">
        <label htmlFor="aiwrite-video" className="flex items-center gap-1.5 text-xs text-stone-400">
          <Video className="size-3.5" aria-hidden="true" /> Lấy lời thoại từ video YouTube / TikTok
        </label>
        <div className="flex min-w-0 gap-2">
          <input id="aiwrite-video" type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Dán link video…" autoComplete="off" className={`${INPUT} min-w-0 flex-1`} />
          <Button type="submit" size="sm" variant="secondary" busy={state.status === "loading"} disabled={!url.trim()}>Lấy lời thoại</Button>
        </div>
      </form>
      {state.status === "loading" && state.slow > 0 && (
        <p role="status" className="mt-2 text-xs text-stone-400">Video dài hoặc nguồn phản hồi chậm – đang lấy tiếp… ({state.slow} giây, thường dưới 1 phút)</p>
      )}
      {state.status === "error" && <p role="alert" className="mt-2 text-xs text-rose-300">{state.error}</p>}
      {state.status === "done" && t && (
        <div className="mt-2 space-y-2 text-xs text-stone-400">
          <p role="status">
            Đã điền lời thoại ({t.text.length.toLocaleString("vi-VN")} ký tự{t.language ? `, ngôn ngữ ${t.language}` : ""}) · Nguồn: {VIDEO_SOURCE[t.source] || "video"}.
            Bấm nút bên dưới để AI xử lý.
          </p>
          {t.opening && (
            <div className="rounded-xl border border-white/[0.07] bg-black/25 p-2.5">
              <div className="mb-1 flex items-center justify-between text-[11px] uppercase tracking-wider text-stone-500">
                Câu mở đầu (hook)
                <Button size="icon" variant="ghost" icon={Copy} aria-label="Sao chép câu mở đầu" onClick={() => copy(t.opening)} />
              </div>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-stone-100">{t.opening}</p>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

function Result({ r, onNote }) {
  if (r.mode === "caption") {
    return (
      <div className="space-y-2">
        {r.items.map((c, i) => (
          <div key={c} className="rounded-xl border border-white/[0.07] bg-black/25 p-3">
            <div className="mb-1 flex items-center justify-between text-[11px] uppercase tracking-wider text-stone-500">
              Phương án {i + 1}
              <Button size="icon" variant="ghost" icon={Copy} aria-label={`Sao chép phương án ${i + 1}`} onClick={() => copy(c)} />
            </div>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-stone-100">{c}</p>
          </div>
        ))}
      </div>
    );
  }
  const text = resultText(r);
  return (
    <div className="rounded-xl border border-white/[0.07] bg-black/25 p-3">
      {r.mode === "summary" ? (
        <>
          {r.tldr && <p className="text-sm font-medium leading-relaxed text-white">{r.tldr}</p>}
          <ul className="mt-2 space-y-1">{(r.items || []).map((x) => <li key={x} className="flex gap-2 text-sm text-stone-200"><span aria-hidden="true">•</span>{x}</li>)}</ul>
        </>
      ) : (
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-stone-100">{r.text}</p>
      )}
      {r.note && <p className="mt-2 border-t border-white/[0.06] pt-2 text-xs text-stone-400">{r.note}</p>}
      <div className="mt-2 flex flex-wrap justify-end gap-1">
        <Button size="sm" variant="ghost" icon={Copy} onClick={() => copy(text)}>Sao chép</Button>
        <Button size="sm" variant="ghost" icon={NotebookPen} onClick={() => onNote(text)}>Lưu vào Ghi chú</Button>
      </div>
    </div>
  );
}

export default function AiViet({ payload, onTab }) {
  const [tab, setTab] = useStoredState("aiwrite.tab", "caption");
  // Bao tab dang xem cho Sanh -> URL / tieu de trang theo tab (P0-3)
  useEffect(() => { onTab?.(tab); }, [tab, onTab]);
  const [texts, setTexts] = useStoredState("aiwrite.drafts", {});
  const [o, setO] = useStoredState("aiwrite.opts", { platform: "facebook", tone: "vui", lang: "en", length: "vua", goal: "haynhat", emoji: true, hashtags: true });
  const [history, setHistory] = useStoredState("aiwrite.history", []);
  const [, setNotes] = useStoredState("notes.items", []);
  const [quota, setQuota] = useState(null);
  const [state, setState] = useState({ status: "idle", data: null, error: "" });
  const [video, setVideo] = useState(false); // server da bat Monid?
  useEffect(() => {
    if (TABS.some((t) => t.id === payload?.tab)) setTab(payload.tab);
  }, [payload, setTab]);
  useEffect(() => {
    let alive = true;
    api("/api/tarot?kind=write").then((r) => alive && setQuota(r.quota || null)).catch(() => {});
    api("/api/video-transcript").then((r) => alive && setVideo(r.enabled === true)).catch(() => {});
    return () => { alive = false; };
  }, []);
  const mode = TABS.some((t) => t.id === tab) ? tab : "caption";
  const text = (texts && texts[mode]) || "";
  const setText = (v) => setTexts((t) => ({ ...(t || {}), [mode]: v.slice(0, LIMITS[mode]) }));
  const setOpt = (k, v) => setO((x) => ({ ...(x || {}), [k]: v }));
  const limited = quota && !quota.unlimited && Number.isInteger(quota.remaining);

  const run = async () => {
    if (text.trim().length < 3 || state.status === "loading") return;
    setState({ status: "loading", data: null, error: "" });
    try {
      const res = await api("/api/tarot", { method: "POST", body: JSON.stringify({ kind: "write", mode, text, ...o }) });
      if (res.quota) setQuota(res.quota);
      setState({ status: "done", data: res.reading, error: "" });
      setHistory((h) => [{ at: Date.now(), mode, input: text.slice(0, 200), output: resultText(res.reading).slice(0, 1500) }, ...(Array.isArray(h) ? h : [])].slice(0, 20));
    } catch (err) {
      if (err.data?.quota) setQuota(err.data.quota);
      setState({ status: "error", data: null, error: err.message || "AI chưa xử lý được", code: err.code });
    }
  };
  const toNote = (body) => {
    const title = `${TABS.find((t) => t.id === mode)?.label}: ${text.slice(0, 40).replace(/\s+/g, " ")}`;
    setNotes((l) => [{ id: `n${Date.now().toString(36)}`, title, body, pinned: false, updated: Date.now() }, ...(Array.isArray(l) ? l : [])]);
    toast.success("Đã lưu vào Ghi chú");
  };
  const k = { ai: state }; // cho AiStatus

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-3 py-2">
        <Segmented label="Công cụ" value={mode} onChange={(v) => { setTab(v); setState({ status: "idle", data: null, error: "" }); }} options={TABS} />
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto overflow-x-hidden p-3 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-3">
          {video && (mode === "summary" || mode === "caption") && <VideoImport key={mode} onText={setText} />}
          <Panel>
            <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={PLACEHOLDER[mode]} aria-label="Nội dung" rows={mode === "caption" ? 4 : 9} className={TEXTAREA} />
            <div className="mt-2 flex min-w-0 flex-col gap-2">
              {mode === "caption" && (
                <>
                  <Segmented label="Nền tảng" value={o.platform} onChange={(v) => setOpt("platform", v)} options={opts(PLATFORMS)} />
                  <Segmented label="Giọng văn" value={o.tone} onChange={(v) => setOpt("tone", v)} options={opts(TONES)} />
                  <div className="flex flex-wrap gap-2">
                    <Segmented label="Emoji" value={o.emoji ? "1" : "0"} onChange={(v) => setOpt("emoji", v === "1")} options={[{ id: "1", label: "Có emoji" }, { id: "0", label: "Không emoji" }]} />
                    <Segmented label="Hashtag" value={o.hashtags ? "1" : "0"} onChange={(v) => setOpt("hashtags", v === "1")} options={[{ id: "1", label: "Có hashtag" }, { id: "0", label: "Không" }]} />
                  </div>
                </>
              )}
              {mode === "summary" && <Segmented label="Độ dài" value={o.length} onChange={(v) => setOpt("length", v)} options={opts(LENGTHS)} />}
              {mode === "translate" && (
                <label className="flex items-center gap-2 text-xs text-stone-400">
                  Dịch sang
                  <select value={o.lang} onChange={(e) => setOpt("lang", e.target.value)} className={INPUT}>
                    {LANGS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </select>
                </label>
              )}
              {mode === "rewrite" && <Segmented label="Mục tiêu" value={o.goal} onChange={(v) => setOpt("goal", v)} options={opts(GOALS)} />}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {quota && limited && quota.remaining <= 0 ? (
                <a href="/tai-khoan" className="text-sm text-stone-200 underline underline-offset-4">Hết lượt hôm nay · Đăng ký tài khoản</a>
              ) : (
                <Button size="sm" variant="primary" icon={WandSparkles} busy={state.status === "loading"} disabled={text.trim().length < 3} onClick={run} data-testid="aiwrite-run">
                  {mode === "caption" ? "Viết caption" : mode === "summary" ? "Tóm tắt" : mode === "translate" ? "Dịch" : "Viết lại"}
                  {limited && <span className="ml-1 tabular-nums opacity-70">· còn {quota.remaining}/{quota.limit}</span>}
                </Button>
              )}
              {text && <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setText("")}>Xóa</Button>}
            </div>
          </Panel>
          {/* Han muc hien tai ro rang + waitlist Premium (do nhu cau, chua thu tien - Monetization buoc 2) */}
          <p className="px-1 text-xs text-stone-400" data-testid="aiwrite-quota">
            {quota?.unlimited
              ? "Tài khoản đã duyệt: dùng không giới hạn."
              : `Miễn phí: ${quota?.limit || 10} lượt/ngày cho AI Viết${limited ? ` · hôm nay còn ${quota.remaining}` : ""} · làm mới lúc 00:00 (giờ VN).`}
          </p>
          <WaitlistCta source="aiviet-premium" title="AI Viết Premium – sắp ra mắt" cta="Giữ chỗ"
            desc="Nhiều lượt hơn, văn bản dài hơn, ưu tiên tốc độ. Đăng ký để được báo đầu tiên.">
            Hiện tại: <b className="text-stone-100">miễn phí {quota?.limit || 10} lượt/ngày</b>{limited ? <> (hôm nay còn {quota.remaining})</> : null}, làm mới lúc 00:00. Premium chưa mở bán – giá sẽ báo trước qua email, bạn tự quyết có mua hay không.
          </WaitlistCta>
          <DonateCta from="aiviet" />
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <AiStatus k={k} onRetry={run} loadingText="AI đang viết…" />
          {state.status === "done" && state.data && <Result r={state.data} onNote={toNote} />}
          {state.status === "idle" && Array.isArray(history) && history.filter((h) => h.mode === mode).length > 0 && (
            <Panel title="Gần đây" action={<Button size="sm" variant="ghost" onClick={() => setHistory((h) => (Array.isArray(h) ? h : []).filter((x) => x.mode !== mode))}>Xóa</Button>}>
              <ul className="space-y-2">
                {history.filter((h) => h.mode === mode).slice(0, 8).map((h) => (
                  <li key={h.at} className="rounded-xl bg-black/20 px-3 py-2">
                    <div className="truncate text-[11px] text-stone-500">{new Date(h.at).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" })} · {h.input}</div>
                    <p className="mt-0.5 line-clamp-3 whitespace-pre-wrap text-xs text-stone-200">{h.output}</p>
                    <div className="mt-1 flex justify-end"><Button size="sm" variant="ghost" icon={Copy} onClick={() => copy(h.output)}>Sao chép</Button></div>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
