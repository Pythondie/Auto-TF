"use client";

// Quan ly Affiliate (Shopee) - CHI admin (tai rieng, khach khong tai JS nay; API /api/admin/affiliate tra 401 voi khach).
// Dan nhanh: ten, gia / khuyen mai, link anh, link Shopee Affiliate, danh muc, bat / tat -> hien tren Goc Deal ngay
// (toi da ~2 phut do cache CDN), khong sua code / deploy lai. Kiem tra URL o trinh duyet + kiem lai o server.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, ExternalLink, Eye, EyeOff, Gem, Pencil, Plus, RefreshCw, Save, Sparkles, Trash2, Undo2, X } from "lucide-react";
import { CATEGORIES, DealError, FINANCE_CATEGORY, LIMITS, categoryLabel, checkHttpsUrl, cleanDeal, safeHref } from "@/lib/affiliate-rules";
import { api } from "../_lib/api";
import { setDealsMeta } from "../_lib/deals";
import DealImage from "./DealImage";
import Button from "../_ui/Button";
import { toast } from "../_ui/toast";

const API = "/api/admin/affiliate";
const EMPTY = { title: "", price_label: "", description: "", image_url: "", affiliate_url: "", category: "khac", sort_order: 0, is_active: true };
const VIP_MODE_VI = {
  normal: "Như mọi người",
  compact: "Gọn hơn (danh sách nhỏ, không ảnh lớn)",
  hidden: "Ẩn hẳn Góc Deal với thành viên đã duyệt",
};
const send = (method, body) => api(API, { method, body: JSON.stringify(body) });
// Tu dien bang AI: server doc metadata link + AI (key chi o server) -> goi y; KHONG luu deal
const AUTOFILL_API = "/api/admin/affiliate/autofill";
const FIELD_VI = { title: "Tên", price_label: "Giá", category: "Danh mục", image_url: "Ảnh", description: "Mô tả" };
const shortUrl = (u) => String(u || "").replace(/^https:\/\//, "");
// Nguon goi y hien canh "Da dien goi y": AI + metadata trang + van ban dan + duong dan dich
const sourceLabel = (src) => [
  src.ai && (src.aiKey ? `AI (${src.aiKey}${src.model ? ` · ${src.model}` : ""})` : "AI"),
  src.fetched && "metadata trang",
  src.pasted && "văn bản dán",
  !src.fetched && src.resolved && "đường dẫn đích",
].filter(Boolean).join(" + ") || "suy đoán từ link";

const FIELD = "h-10 w-full min-w-0 rounded-control border border-white/12 bg-black/30 px-3 text-sm text-stone-100 outline-offset-2 placeholder:text-stone-600 hover:border-white/25 focus:border-accent-400/50 aria-[invalid=true]:border-blood-500/70";

const TEXTAREA = `${FIELD.replace("h-10 ", "")} min-h-[4.5rem] resize-y py-2 leading-relaxed`;

function Field({ label, hint, error, children, className = "" }) {
  return (
    <label className={`block min-w-0 text-xs text-stone-400 ${className}`}>
      <span className="mb-1 flex items-baseline justify-between gap-2">
        <span>{label}</span>
        {hint && <span className="text-[11px] text-stone-600">{hint}</span>}
      </span>
      {children}
      {error && <span role="alert" className="mt-1 block text-[11px] text-red-300">{error}</span>}
    </label>
  );
}

export default function AffiliatePanel() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(null); // { deals, settings, hosts }
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null); // id dang sua | null = them moi
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [armed, setArmed] = useState(null); // id cho xac nhan xoa
  // { busy, url, result: { filled, warnings, source }, error, prev (form truoc khi dien -> Hoan tac) }
  const [auto, setAuto] = useState(null);
  // O "Dan nhanh thong tin": text copy tu Shopee -> chi gui len khi tu dien (khong luu vao deal)
  const [paste, setPaste] = useState("");
  const pasteRef = useRef(null);
  const formRef = useRef(form);
  useEffect(() => { formRef.current = form; }, [form]);

  const syncMeta = (deals, settings) => setDealsMeta({ enabled: settings.enabled, vipMode: settings.vipMode, count: deals.filter((d) => d.is_active).length });

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const d = await api(API);
      setData(d);
      syncMeta(d.deals, d.settings);
    } catch (err) {
      setLoadError(err.message || "Không tải được danh sách deal");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open && !data && !loading) load();
  }, [open, data, loading, load]);

  useEffect(() => {
    if (!armed) return undefined;
    const t = setTimeout(() => setArmed(null), 3500);
    return () => clearTimeout(t);
  }, [armed]);

  const set = (k) => (e) => {
    const v = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((x) => ({ ...x, [k]: undefined }));
  };

  const replaceDeal = (deal) => setData((d) => {
    const deals = d.deals.some((x) => x.id === deal.id) ? d.deals.map((x) => (x.id === deal.id ? deal : x)) : [deal, ...d.deals];
    deals.sort((a, b) => a.sort_order - b.sort_order || b.created_at - a.created_at);
    syncMeta(deals, d.settings);
    return { ...d, deals };
  });

  const resetForm = () => {
    setForm(EMPTY);
    setEditing(null);
    setErrors({});
    setAuto(null);
    setPaste("");
  };

  function onPaste(e) {
    const v = e.target.value.slice(0, LIMITS.paste);
    setPaste(v);
    setErrors((x) => ({ ...x, paste_text: undefined }));
    // Text dan co kem link Shopee ma o link con trong -> dien san link (van phai qua kiem tra ten mien)
    if (!formRef.current.affiliate_url.trim() && data?.hosts) {
      const found = (v.match(/https:\/\/[^\s"'<>()]+/g) || []).map((u) => u.replace(/[.,;:!?]+$/, "")).find((u) => !checkHttpsUrl(u, data.hosts.link).error);
      if (found) setForm((f) => ({ ...f, affiliate_url: found }));
    }
  }

  async function runAutofill() {
    const url = form.affiliate_url.trim();
    setAuto({ busy: true, url });
    setErrors((x) => ({ ...x, affiliate_url: undefined, paste_text: undefined }));
    try {
      const r = await api(AUTOFILL_API, { method: "POST", body: JSON.stringify({ url, text: paste.trim() }) });
      const cur = formRef.current;
      // Admin da doi link trong luc cho -> bo ket qua cu
      if (cur.affiliate_url.trim() !== url) {
        setAuto(null);
        return;
      }
      const s = r.suggestion || {};
      const next = { ...cur };
      // Chi ghi de o co goi y (o trong / khong chac -> giu nguyen gia tri admin da nhap)
      for (const k of ["title", "price_label", "description", "image_url"]) if (s[k]) next[k] = s[k];
      if (s.category && (s.category !== "khac" || cur.category === "khac")) next.category = s.category;
      setForm(next);
      setErrors({});
      setAuto({ busy: false, url, result: r, prev: cur });
      // Khong dien duoc gi + chua dan text -> dua con tro toi o "Dan nhanh" (phuong an du phong)
      if (!r.filled?.includes("title") && !paste.trim()) requestAnimationFrame(() => pasteRef.current?.focus());
    } catch (err) {
      if (err.data?.field === "affiliate_url" || err.data?.field === "paste_text") {
        setErrors({ [err.data.field]: err.message });
        setAuto(null);
      } else {
        setAuto({ busy: false, url, error: err.message || "Không tự điền được – hãy nhập tay." });
      }
    }
  }

  function undoAutofill() {
    if (auto?.prev) setForm(auto.prev);
    setAuto(null);
  }

  async function submit(e) {
    e.preventDefault();
    // Kiem tra truoc o trinh duyet (cung quy tac voi server) -> bao loi ngay canh o nhap
    try {
      cleanDeal(form, { linkHosts: data?.hosts?.link, imageHosts: data?.hosts?.image });
    } catch (err) {
      if (err instanceof DealError) {
        setErrors({ [err.field || "_"]: err.message });
        return;
      }
      throw err;
    }
    setSaving(true);
    try {
      const body = { ...form, sort_order: Number(form.sort_order) || 0 };
      const r = editing ? await send("PATCH", { id: editing, ...body }) : await send("POST", body);
      replaceDeal(r.deal);
      toast.success(editing ? "Đã lưu deal" : "Đã thêm deal", { description: r.deal.is_active ? "Hiện trên Góc Deal trong ~2 phút." : "Deal đang tắt – bật khi muốn hiển thị." });
      resetForm();
    } catch (err) {
      if (err.data?.field) setErrors({ [err.data.field]: err.message });
      else toast.error("Không lưu được deal", { description: err.message });
    } finally {
      setSaving(false);
    }
  }

  async function toggle(deal) {
    setBusyId(deal.id);
    try {
      const r = await send("PATCH", { id: deal.id, is_active: !deal.is_active });
      replaceDeal(r.deal);
    } catch (err) {
      toast.error("Không đổi được trạng thái", { description: err.message });
    } finally {
      setBusyId(null);
    }
  }

  async function remove(deal) {
    if (armed !== deal.id) {
      setArmed(deal.id);
      return;
    }
    setArmed(null);
    setBusyId(deal.id);
    try {
      await send("DELETE", { id: deal.id });
      setData((d) => {
        const deals = d.deals.filter((x) => x.id !== deal.id);
        syncMeta(deals, d.settings);
        return { ...d, deals };
      });
      if (editing === deal.id) resetForm();
      toast.success("Đã xóa deal");
    } catch (err) {
      toast.error("Không xóa được deal", { description: err.message });
    } finally {
      setBusyId(null);
    }
  }

  async function saveSettings(patch) {
    setBusyId("settings");
    try {
      const r = await send("PATCH", { settings: patch });
      setData((d) => {
        syncMeta(d.deals, r.settings);
        return { ...d, settings: r.settings };
      });
    } catch (err) {
      toast.error("Không lưu được cấu hình", { description: err.message });
    } finally {
      setBusyId(null);
    }
  }

  function edit(deal) {
    setEditing(deal.id);
    setErrors({});
    setAuto(null);
    setPaste("");
    setForm({
      title: deal.title, price_label: deal.price_label, description: deal.description, image_url: deal.image_url,
      affiliate_url: deal.affiliate_url, category: deal.category, sort_order: deal.sort_order, is_active: deal.is_active,
    });
  }

  const deals = useMemo(() => data?.deals || [], [data]);
  const linkOk = Boolean(data && !checkHttpsUrl(form.affiliate_url, data.hosts.link).error);
  const activeCount = deals.filter((d) => d.is_active).length;
  const settings = data?.settings;
  const summary = !data ? "Chỉ admin"
    : !settings.enabled ? "Đang tắt trên web"
    : `${activeCount} đang bật / ${deals.length} deal`;

  return (
    <details
      className="lg group rounded-[var(--glass-radius-lg)]"
      data-testid="affiliate-panel"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-panel px-4 py-3 outline-offset-2 [&::-webkit-details-marker]:hidden">
        <Gem className="size-5 shrink-0 text-amber-300/80" strokeWidth={1.75} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-stone-100">Quản lý Affiliate (Shopee · tài chính)</span>
          <span className="block truncate text-xs text-stone-500">Góc Deal trên WebOS · <span className={settings && !settings.enabled ? "text-amber-200" : "text-stone-400"}>{summary}</span></span>
        </span>
        <span aria-hidden="true" className="text-xs text-stone-500 transition-transform duration-200 group-open:rotate-180">▾</span>
      </summary>

      <div className="@container space-y-4 px-4 pb-4">
        {loadError && (
          <p role="alert" className="flex flex-wrap items-center gap-2 rounded-xl border border-blood-500/30 bg-blood-500/[0.07] px-3 py-2 text-xs text-red-200">
            <span className="flex-1">{loadError}</span>
            <Button size="sm" icon={RefreshCw} busy={loading} onClick={load}>Thử lại</Button>
          </p>
        )}
        {!data && loading && <p className="text-xs text-stone-500" role="status">Đang tải danh sách deal…</p>}

        {data && (
          <>
            {/* ------------------------------------------------ cau hinh widget */}
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/[0.07] bg-black/20 p-3" data-testid="affiliate-settings">
              <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm text-stone-200">
                <input type="checkbox" checked={settings.enabled} disabled={busyId === "settings"} onChange={(e) => saveSettings({ enabled: e.target.checked })}
                  className="size-4 accent-[var(--color-accent-400)]" data-testid="affiliate-enabled" />
                Hiện Góc Deal trên web
              </label>
              <label className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-xs text-stone-400">
                Ưu tiên thành viên
                <select value={settings.vipMode} disabled={busyId === "settings"} onChange={(e) => saveSettings({ vipMode: e.target.value })}
                  className="h-9 min-w-0 flex-1 rounded-control border border-white/12 bg-black/30 px-2.5 text-sm text-stone-200 outline-offset-2 hover:border-white/25" data-testid="affiliate-vipmode">
                  {Object.entries(VIP_MODE_VI).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </label>
              <Button size="sm" variant="ghost" icon={RefreshCw} busy={loading} onClick={load}>Làm mới</Button>
            </div>

            {/* ------------------------------------------------ form them / sua */}
            <form onSubmit={submit} noValidate className="grid gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3 @2xl:grid-cols-[112px_1fr]" data-testid="affiliate-form">
              <div className="flex flex-col items-center gap-1.5">
                <DealImage src={form.image_url} alt="Xem trước" className="size-28 rounded-xl border border-white/10" iconClass="size-8" testId="affiliate-preview" />
                <span className="text-[11px] text-stone-500">Xem trước ảnh</span>
              </div>
              <div className="grid min-w-0 gap-3 @lg:grid-cols-2">
                <div className="grid min-w-0 items-start gap-2 @md:grid-cols-[1fr_auto] @lg:col-span-2">
                  <Field label={form.category === FINANCE_CATEGORY ? "Link affiliate (AccessTrade…) *" : "Link Shopee Affiliate *"} error={errors.affiliate_url}>
                    <input value={form.affiliate_url} onChange={set("affiliate_url")} inputMode="url" placeholder={form.category === FINANCE_CATEGORY ? "https://shorten.asia/… hoặc https://go.isclix.com/deep_link/…" : "https://s.shopee.vn/…"} aria-invalid={Boolean(errors.affiliate_url)} className={FIELD} data-testid="affiliate-url" />
                  </Field>
                  <Button type="button" size="sm" icon={Sparkles} busy={Boolean(auto?.busy)} disabled={!linkOk || saving}
                    onClick={runAutofill} className="!h-10 @md:mt-5" data-testid="affiliate-autofill"
                    title={linkOk ? "Đọc thông tin từ link và điền gợi ý vào form (chưa lưu)" : "Dán link Shopee hợp lệ (https://s.shopee.vn/…) trước"}>
                    {auto?.busy ? "Đang đọc link…" : "Tự điền bằng AI"}
                  </Button>
                </div>
                {!auto && linkOk && (!data.ai || data.aiStatus?.issues?.length > 0) && (
                  <div className="-mt-1 space-y-0.5 text-[11px] text-stone-500 @lg:col-span-2" data-testid="affiliate-ai-status">
                    {!data.ai && <p>AI chưa cấu hình trên server – nút sẽ chỉ điền từ link / văn bản dán.</p>}
                    {/* Chan doan tu server (chi admin): ten bien + trang thai, khong bao gio co gia tri key */}
                    {(data.aiStatus?.issues || []).slice(0, 3).map((t) => <p key={t} className="text-amber-200/70">• {t}</p>)}
                  </div>
                )}
                <Field label="Dán nhanh thông tin / text sản phẩm (tùy chọn)" hint={`${paste.length}/${LIMITS.paste}`} error={errors.paste_text} className="@lg:col-span-2">
                  <textarea ref={pasteRef} value={paste} onChange={onPaste} maxLength={LIMITS.paste} rows={2} aria-invalid={Boolean(errors.paste_text)}
                    placeholder="Dự phòng khi link rút gọn bị Shopee chặn: copy tên, giá, mô tả… từ trang Shopee / Shopee Affiliate rồi dán vào đây và bấm Tự điền. Chỉ dùng để điền, không lưu."
                    className={TEXTAREA} data-testid="affiliate-paste" />
                </Field>
                {auto && !auto.busy && (
                  <div role="status" aria-live="polite" data-testid="affiliate-autofill-status"
                    className={`rounded-xl border px-3 py-2.5 text-xs @lg:col-span-2 ${auto.error ? "border-blood-500/30 bg-blood-500/[0.07] text-red-200" : "border-accent-400/25 bg-accent-400/[0.06] text-stone-300"}`}>
                    <div className="flex items-start gap-2">
                      {auto.error ? <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden="true" /> : <Sparkles className="mt-px size-3.5 shrink-0 text-accent-300" aria-hidden="true" />}
                      <div className="min-w-0 flex-1 space-y-1">
                        {auto.error ? <p>{auto.error}</p> : (
                          <>
                            <p className="text-stone-200">
                              {auto.result.filled.length
                                ? <>Đã điền gợi ý: <b className="font-medium">{auto.result.filled.map((k) => FIELD_VI[k]).join(", ")}</b></>
                                : auto.result.source.pasted ? "Chưa điền được ô nào từ link / văn bản dán." : "Chưa điền được ô nào từ link này."}
                              {auto.result.filled.length > 0 && <span className="text-stone-500"> · {sourceLabel(auto.result.source)}</span>}
                            </p>
                            {auto.result.source.resolved && auto.result.source.resolved !== auto.url && (
                              <p className="truncate text-stone-500" title={auto.result.source.resolved} data-testid="affiliate-autofill-resolved">
                                Link đích: <span className="text-stone-400">{shortUrl(auto.result.source.resolved)}</span>
                              </p>
                            )}
                            {auto.result.warnings.length > 0 && (
                              <ul className="space-y-0.5 text-amber-200/90" data-testid="affiliate-autofill-warnings">
                                {auto.result.warnings.map((w) => <li key={w}>• {w}</li>)}
                              </ul>
                            )}
                            {auto.result.source.aiHint && (
                              <p className="break-words text-stone-500" data-testid="affiliate-autofill-aihint">Chẩn đoán AI: {auto.result.source.aiHint}</p>
                            )}
                            <p className="text-stone-500">Chưa lưu gì – kiểm tra lại rồi bấm <b className="font-medium text-stone-300">{editing ? "Lưu thay đổi" : "Thêm deal"}</b>.</p>
                          </>
                        )}
                      </div>
                      <span className="flex shrink-0 items-center gap-1">
                        {auto.prev && <Button size="sm" variant="ghost" icon={Undo2} onClick={undoAutofill} data-testid="affiliate-autofill-undo">Hoàn tác</Button>}
                        <Button size="icon" variant="ghost" className="!size-8" icon={X} aria-label="Ẩn thông báo tự điền" onClick={() => setAuto(null)} />
                      </span>
                    </div>
                  </div>
                )}
                <Field label="Tên sản phẩm *" hint={`${form.title.length}/${LIMITS.title}`} error={errors.title} className="@lg:col-span-2">
                  <input value={form.title} onChange={set("title")} maxLength={LIMITS.title} placeholder="Tai nghe Bluetooth chống ồn…" aria-invalid={Boolean(errors.title)} className={FIELD} data-testid="affiliate-title" />
                </Field>
                <Field label="Giá / khuyến mãi" hint={`${form.price_label.length}/${LIMITS.price}`} error={errors.price_label}>
                  <input value={form.price_label} onChange={set("price_label")} maxLength={LIMITS.price} placeholder="199.000đ · -35%" className={FIELD} data-testid="affiliate-price" />
                </Field>
                <Field label="Danh mục" hint={form.category === FINANCE_CATEGORY ? "Hiện ở trang giá vàng, tỷ giá, lãi suất – không hiện ở Góc Deal" : undefined} error={errors.category}>
                  <select value={form.category} onChange={set("category")} className={FIELD} data-testid="affiliate-category">
                    {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                </Field>
                <Field label="Link ảnh sản phẩm" hint="https, CDN Shopee / Lazada / TikTok…" error={errors.image_url} className="@lg:col-span-2">
                  <input value={form.image_url} onChange={set("image_url")} inputMode="url" placeholder="https://down-vn.img.susercontent.com/file/…" aria-invalid={Boolean(errors.image_url)} className={FIELD} data-testid="affiliate-image" />
                </Field>
                <Field label="Mô tả ngắn / tag nổi bật" hint={`${form.description.length}/${LIMITS.description}`} error={errors.description} className="@lg:col-span-2">
                  <input value={form.description} onChange={set("description")} maxLength={LIMITS.description} placeholder="Freeship · Mall chính hãng · pin 30 giờ" className={FIELD} data-testid="affiliate-desc" />
                </Field>
                <Field label="Thứ tự (nhỏ lên trước)" error={errors.sort_order}>
                  <input type="number" value={form.sort_order} onChange={set("sort_order")} min={-LIMITS.sort} max={LIMITS.sort} step={1} aria-invalid={Boolean(errors.sort_order)} className={FIELD} data-testid="affiliate-sort" />
                </Field>
                <label className="flex min-h-10 cursor-pointer items-center gap-2 self-end text-sm text-stone-200">
                  <input type="checkbox" checked={form.is_active} onChange={set("is_active")} className="size-4 accent-[var(--color-accent-400)]" data-testid="affiliate-active" />
                  Hiển thị ngay
                </label>
                {errors._ && <p role="alert" className="text-xs text-red-300 @lg:col-span-2">{errors._}</p>}
                <div className="flex flex-wrap gap-2 @lg:col-span-2">
                  <Button type="submit" variant="primary" size="sm" icon={editing ? Save : Plus} busy={saving} data-testid="affiliate-submit">{editing ? "Lưu thay đổi" : "Thêm deal"}</Button>
                  {(editing || form !== EMPTY || paste) && <Button size="sm" variant="ghost" icon={X} onClick={resetForm} disabled={saving}>{editing ? "Hủy sửa" : "Xóa form"}</Button>}
                </div>
              </div>
            </form>

            {/* ------------------------------------------------ danh sach */}
            {deals.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-white/10 px-3 py-6 text-center text-xs text-stone-500" data-testid="affiliate-empty">
                Chưa có deal nào. Dán thông tin sản phẩm ở form trên – Góc Deal chỉ hiện trên Dock khi có ít nhất 1 deal đang bật.
              </p>
            ) : (
              <ul className="divide-y divide-white/[0.05] rounded-2xl border border-white/[0.07]" data-testid="affiliate-list">
                {deals.map((d) => {
                  const href = safeHref(d.affiliate_url);
                  return (
                    <li key={d.id} className={`flex flex-wrap items-center gap-3 p-2.5 ${d.is_active ? "" : "opacity-60"} ${editing === d.id ? "bg-accent-400/[0.06]" : ""}`} data-testid="affiliate-item">
                      <DealImage src={d.image_url} alt="" className="size-12 shrink-0 rounded-lg" iconClass="size-4" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-stone-100">{d.title}</span>
                        <span className="block truncate text-[11px] text-stone-500">
                          {categoryLabel(d.category)}{d.price_label && <> · <span className="text-gold">{d.price_label}</span></>} · #{d.sort_order} · {d.is_active ? <span className="text-emerald-300">đang hiện</span> : "đang tắt"}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1">
                        {href && (
                          <a href={href} target="_blank" rel="noopener noreferrer sponsored" aria-label={`Mở link affiliate: ${d.title}`}
                            className="grid size-9 place-items-center rounded-full text-stone-400 outline-offset-2 hover:bg-white/10 hover:text-stone-100">
                            <ExternalLink className="size-4" aria-hidden="true" />
                          </a>
                        )}
                        <Button size="icon" variant="ghost" className="!size-9" icon={d.is_active ? EyeOff : Eye} busy={busyId === d.id} aria-label={d.is_active ? `Tắt hiển thị: ${d.title}` : `Bật hiển thị: ${d.title}`} onClick={() => toggle(d)} data-testid="affiliate-toggle" />
                        <Button size="icon" variant="ghost" className="!size-9" icon={Pencil} aria-label={`Sửa: ${d.title}`} onClick={() => edit(d)} data-testid="affiliate-edit" />
                        <Button size="icon" variant={armed === d.id ? "danger" : "ghost"} className="!size-9" icon={armed === d.id ? Check : Trash2} disabled={busyId === d.id}
                          aria-label={armed === d.id ? `Bấm lần nữa để xóa: ${d.title}` : `Xóa: ${d.title}`} onClick={() => remove(d)} data-testid="affiliate-delete" />
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="text-[11px] leading-relaxed text-stone-600">
              Link affiliate chỉ nhận https và tên miền {data.hosts.link.join(", ")}. Ảnh chỉ nhận https từ CDN quen thuộc (Shopee susercontent, Lazada, TikTok…).
              Thay đổi hiện trên web sau tối đa ~2 phút (cache CDN), không cần deploy.
            </p>
          </>
        )}
      </div>
    </details>
  );
}
