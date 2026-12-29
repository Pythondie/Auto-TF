"use client";

// Tien ich: Gia vang (SJC, PNJ, the gioi quy doi) · Ty gia + doi tien · Doi don vi (lib/units).
// Gia lay tu /api/market (may chu gom nguon + dem 10 phut); lan tai gan nhat luu tren may -> mat mang van xem duoc.
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDownUp, Coins, Landmark, RefreshCw, Ruler } from "lucide-react";
import { UNIT_GROUPS, convert, formatNumber } from "@/lib/units";
import { api } from "../_lib/api";
import { useStoredState } from "../_lib/storage";
import Button from "../_ui/Button";
import { EmptyState } from "../_ui/States";
import { Maintenance, SourceLine, StaleBanner } from "../_components/data/DataStatus";
import { INPUT, Panel, Segmented } from "./huyen-ui";
import WaitlistCta from "../_components/WaitlistCta";
import DonateCta from "../_components/DonateCta";
import { updatedAt } from "@/lib/data/format";

const TABS = [
  { id: "vang", label: "Giá vàng", icon: Coins },
  { id: "tygia", label: "Tỷ giá", icon: Landmark },
  { id: "donvi", label: "Đổi đơn vị", icon: Ruler },
];
const FX_NAMES = {
  USD: "Đô la Mỹ", EUR: "Euro", JPY: "Yên Nhật", CNY: "Nhân dân tệ", KRW: "Won Hàn", GBP: "Bảng Anh", AUD: "Đô Úc", SGD: "Đô Singapore",
  THB: "Baht Thái", TWD: "Đài tệ", HKD: "Đô Hồng Kông", CAD: "Đô Canada", CHF: "Franc Thụy Sĩ", MYR: "Ringgit", LAK: "Kíp Lào", KHR: "Riel", RUB: "Rúp Nga", INR: "Rupee Ấn",
};
const vnd = (n) => (Number.isFinite(n) ? Math.round(n).toLocaleString("vi-VN") : "–");
const million = (n) => (Number.isFinite(n) ? `${(n / 1e6).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} tr` : "–");
const ago = (iso) => {
  const t = Date.parse(iso);
  if (!t) return "";
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? "vừa xong" : m < 60 ? `${m} phút trước` : m < 1440 ? `${Math.round(m / 60)} giờ trước` : new Date(t).toLocaleDateString("vi-VN");
};

/** Ban moi hon theo moc `at` (du lieu may chu render san vs ban luu tren may). */
const newer = (a, b) => (!a ? b : !b ? a : (Date.parse(b.at) || 0) > (Date.parse(a.at) || 0) ? b : a);

const FX_SOURCES = new Set(["Vietcombank", "open.er-api"]);

/**
 * Chan khoi so lieu (spec v5 0.4 + 1.5): banner "Du lieu luc ..." khi may chu dang dung ban du phong (stale) hoac khi
 * lan tai moi nhat loi va dang hien ban luu tren may; + dong "Nguon: ..., cap nhat ...".
 */
function DataFoot({ m, kind }) {
  const d = m.data;
  const isGold = kind === "gold";
  const sources = isGold
    ? [...new Set([...(d.gold || []).map((g) => g.source), ...(d.world ? ["gold-api.com"] : [])])]
    : (d.sources || []).filter((s) => FX_SOURCES.has(s)).concat(d.sources ? [] : ["open.er-api"]);
  const at = isGold ? d.goldAt || d.at : d.fx?.at || d.at;
  const staleAt = d.stale ? d.staleAt || at : m.error ? at : "";
  return (
    <div className="flex flex-col gap-1.5">
      {staleAt && <StaleBanner at={staleAt} />}
      <SourceLine sources={sources} at={at} />
    </div>
  );
}

/**
 * initial: du lieu may chu da render san (trang /gia-vang, /ty-gia) -> HTML co bang gia ngay ca khi chua chay JS.
 * MOT nguon duy nhat (Task 57): moi noi dung (trang + cua so Tien ich) doc chung khoa "tienich.market" va chi nhan
 * ban MOI HON (newer theo `at`) -> ban server render / ban vua tai duoc ghi vao kho; /api/market tra ban cu (cache
 * CDN / trinh duyet) khong de len ban moi -> khong bao gio 2 moc "cap nhat" khac nhau tren cung man hinh.
 */
function useMarket(initial = null) {
  const [saved, setSaved] = useStoredState("tienich.market", null);
  const [state, setState] = useState({ loading: false, error: "" });
  useEffect(() => {
    if (initial) setSaved((prev) => newer(prev, initial));
  }, [initial, setSaved]);
  const load = useCallback(async () => {
    setState({ loading: true, error: "" });
    try {
      const data = await api("/api/market");
      setSaved((prev) => newer(prev, data));
      setState({ loading: false, error: "" });
    } catch (err) {
      setState({ loading: false, error: err.message || "Chưa lấy được giá" });
    }
  }, [setSaved]);
  useEffect(() => { load(); }, [load]);
  return { data: newer(saved, initial), ...state, reload: load };
}

function Gold({ m, homeLink = false }) {
  const d = m.data;
  const gold = d?.gold || [];
  if (!gold.length && !d?.world) {
    // Khong co ca ban du phong: KHONG render bang rong / so 0 (spec v5 1.5). 3 trang thai rieng:
    //   dang tai (chua co gi) · loi (nguon / mang loi, khong co ban du phong) · rong (nguon tra ve nhung khong co dong gia)
    let body;
    if (m.loading || (!d && !m.error)) body = <EmptyState compact icon={Coins} title="Đang lấy giá vàng…" description="Vui lòng chờ trong giây lát." />;
    else if (m.error || !d) body = <Maintenance onRetry={m.reload} busy={m.loading} homeLink={homeLink} />;
    else body = <EmptyState compact icon={Coins} title="Chưa có dữ liệu giá vàng" description="Nguồn chưa trả về bảng giá. Bạn thử tải lại sau ít phút." action={<Button size="sm" variant="secondary" icon={RefreshCw} onClick={m.reload}>Tải lại</Button>} />;
    return <Panel>{body}</Panel>;
  }
  const sjc = gold.find((g) => /miếng|1L|1 lượng/i.test(g.name)) || gold[0];
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {sjc && (
          <Panel title={sjc.name}>
            <div className="flex items-end justify-between gap-2">
              <div><div className="text-xs text-stone-500">Mua vào</div><div className="font-display text-2xl tabular-nums text-white">{million(sjc.buy)}</div></div>
              <div className="text-right"><div className="text-xs text-stone-500">Bán ra</div><div className="font-display text-2xl tabular-nums text-white">{million(sjc.sell)}</div></div>
            </div>
            <div className="mt-1 text-xs text-stone-500">đồng/lượng · chênh {million(sjc.sell - sjc.buy)}</div>
          </Panel>
        )}
        {d?.world && (
          <Panel title="Vàng thế giới">
            <div className="flex items-end justify-between gap-2">
              <div><div className="text-xs text-stone-500">USD/oz</div><div className="font-display text-2xl tabular-nums text-white">{d.world.usdPerOz.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}</div></div>
              {d.world.vndPerLuong && <div className="text-right"><div className="text-xs text-stone-500">Quy đổi/lượng</div><div className="font-display text-2xl tabular-nums text-white">{million(d.world.vndPerLuong)}</div></div>}
            </div>
            {d.world.vndPerLuong && sjc && <div className="mt-1 text-xs text-stone-500">SJC cao hơn thế giới {million(sjc.sell - d.world.vndPerLuong)}</div>}
          </Panel>
        )}
      </div>
      {gold.length > 0 && (
        <Panel title="Bảng giá (đồng/lượng)">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs uppercase tracking-wider text-stone-500"><th className="py-1 font-normal">Loại</th><th className="py-1 pl-3 text-right font-normal">Mua</th><th className="py-1 pl-3 text-right font-normal">Bán</th></tr></thead>
              <tbody className="divide-y divide-white/[0.05]">
                {gold.map((g) => (
                  <tr key={g.id}>
                    <td className="py-1.5 pr-2 text-stone-200">{g.name} <span className="text-[10px] text-stone-500">{g.source}</span></td>
                    <td className="whitespace-nowrap py-1.5 pl-3 text-right tabular-nums text-stone-300">{vnd(g.buy)}</td>
                    <td className="whitespace-nowrap py-1.5 pl-3 text-right tabular-nums text-white">{vnd(g.sell)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      <DataFoot m={m} kind="gold" />
      <p className="text-xs leading-relaxed text-stone-400">Giá mang tính tham khảo, có thể khác giá mua – bán thực tế tại cửa hàng.</p>
      <GoldCalc gold={gold} />
      <GoldAlertCta m={m} sjc={sjc} />
      <DonateCta from="giavang" />
    </div>
  );
}

// Do nhu cau canh bao gia vang qua email (Monetization buoc 4): CHI thu dang ky, KHONG gui email tu dong (ton phi).
// Ghi ro nguon + gio cua gia dang xem; muon nhan ngay -> canh bao Telegram mien phi san co (/canh-bao).
function GoldAlertCta({ m, sjc }) {
  const d = m.data || {};
  const at = d.goldAt || d.at;
  const src = sjc?.source || (d.gold || [])[0]?.source || "";
  return (
    <WaitlistCta source="gold-alert" icon="bell" title="Báo khi giá vàng biến động" cta="Đăng ký nhận báo"
      desc="Email khi giá tăng/giảm mạnh hoặc tóm tắt mỗi sáng. Đang đo nhu cầu – chưa gửi email tự động.">
      Giá đang xem: {src ? <>nguồn <b className="text-stone-100">{src}</b></> : "nguồn công khai"}{at ? <>, cập nhật <span className="tabular-nums text-stone-100">{updatedAt(at)}</span></> : null}.
      {" "}Giá chỉ mang tính tham khảo. Cần báo ngay? Dùng <a href="/canh-bao" className="text-stone-100 underline underline-offset-4 hover:text-white">cảnh báo qua Telegram</a> (miễn phí 1 cảnh báo).
    </WaitlistCta>
  );
}

function GoldCalc({ gold }) {
  const [qty, setQty] = useState("1");
  const [unit, setUnit] = useState("chi");
  const [type, setType] = useState("");
  const g = gold.find((x) => x.id === type) || gold[0];
  if (!g) return null;
  const luong = (Number(qty) || 0) / (unit === "chi" ? 10 : unit === "phan" ? 100 : 1);
  return (
    <Panel title="Tính tiền vàng">
      <div className="flex flex-wrap items-end gap-2">
        <input type="number" min="0" step="0.1" value={qty} onChange={(e) => setQty(e.target.value)} aria-label="Số lượng" className={`${INPUT} w-24`} />
        <Segmented label="Đơn vị" value={unit} onChange={setUnit} options={[{ id: "phan", label: "Phân" }, { id: "chi", label: "Chỉ" }, { id: "luong", label: "Lượng" }]} />
        <select value={g.id} onChange={(e) => setType(e.target.value)} aria-label="Loại vàng" className={`${INPUT} min-w-[180px] flex-1`}>
          {gold.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-center">
        <div className="rounded-xl bg-white/[0.03] p-2"><div className="text-xs text-stone-500">Bán cho tiệm được</div><div className="font-display text-xl tabular-nums text-white">{vnd(luong * g.buy)} đ</div></div>
        <div className="rounded-xl bg-white/[0.03] p-2"><div className="text-xs text-stone-500">Mua cần trả</div><div className="font-display text-xl tabular-nums text-white">{vnd(luong * g.sell)} đ</div></div>
      </div>
    </Panel>
  );
}

function Fx({ m, homeLink = false }) {
  const rates = m.data?.fx?.vnd;
  const [amount, setAmount] = useState("100");
  const [code, setCode] = useStoredState("tienich.fxCode", "USD");
  const [toVnd, setToVnd] = useState(true);
  if (!rates) {
    return <Panel>{m.loading ? <EmptyState compact icon={Landmark} title="Đang lấy tỷ giá…" /> : <Maintenance onRetry={m.reload} homeLink={homeLink} />}</Panel>;
  }
  const rate = rates[code] || 0;
  const n = Number(amount) || 0;
  const result = toVnd ? n * rate : rate ? n / rate : 0;
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Đổi tiền">
        <div className="flex flex-wrap items-center gap-2">
          <input type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Số tiền" className={`${INPUT} w-36`} />
          <span className="text-sm text-stone-300">{toVnd ? code : "VND"}</span>
          <Button size="icon" variant="ghost" icon={ArrowDownUp} aria-label="Đảo chiều" onClick={() => setToVnd(!toVnd)} />
          <select value={code} onChange={(e) => setCode(e.target.value)} aria-label="Ngoại tệ" className={INPUT}>
            {Object.keys(rates).map((c) => <option key={c} value={c}>{c} – {FX_NAMES[c] || c}</option>)}
          </select>
        </div>
        <div className="mt-3 font-display text-3xl tabular-nums text-white">
          {toVnd ? `${vnd(result)} ₫` : `${result.toLocaleString("vi-VN", { maximumFractionDigits: 2 })} ${code}`}
        </div>
      </Panel>
      <Panel title="1 ngoại tệ = ? đồng">
        <div className="grid gap-1.5 sm:grid-cols-2">
          {Object.entries(rates).map(([c, v]) => (
            <button key={c} type="button" onClick={() => { setCode(c); setToVnd(true); }} className={`flex items-center justify-between rounded-xl px-3 py-1.5 text-sm transition-colors ${c === code ? "bg-white/[0.08]" : "hover:bg-white/[0.04]"}`}>
              <span className="text-stone-200"><b className="font-medium text-white">{c}</b> <span className="text-xs text-stone-500">{FX_NAMES[c]}</span></span>
              <span className="tabular-nums text-stone-100">{v >= 100 ? vnd(v) : v.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}</span>
            </button>
          ))}
        </div>
      </Panel>
      <DataFoot m={m} kind="fx" />
    </div>
  );
}

function Units() {
  const [group, setGroup] = useStoredState("tienich.unitGroup", "length");
  const g = UNIT_GROUPS[group] || UNIT_GROUPS.length;
  const [value, setValue] = useState("1");
  const [from, setFrom] = useState(g.units[0][0]);
  const [to, setTo] = useState(g.units[1][0]);
  const pickGroup = (id) => {
    const ng = UNIT_GROUPS[id];
    setGroup(id);
    setFrom(ng.units[0][0]);
    setTo(ng.units[1][0]);
  };
  const safeFrom = g.units.some((u) => u[0] === from) ? from : g.units[0][0];
  const safeTo = g.units.some((u) => u[0] === to) ? to : g.units[1][0];
  const all = useMemo(() => g.units.map((u) => [u, convert(group, value, safeFrom, u[0])]), [g, group, value, safeFrom]);
  return (
    <div className="flex flex-col gap-3">
      <Segmented label="Loại đơn vị" value={group} onChange={pickGroup} options={Object.entries(UNIT_GROUPS).map(([id, x]) => ({ id, label: x.label }))} />
      <Panel title={g.label}>
        <div className="flex flex-wrap items-center gap-2">
          <input type="number" value={value} onChange={(e) => setValue(e.target.value)} aria-label="Giá trị" className={`${INPUT} w-36`} />
          <select value={safeFrom} onChange={(e) => setFrom(e.target.value)} aria-label="Từ đơn vị" className={INPUT}>
            {g.units.map((u) => <option key={u[0]} value={u[0]}>{u[1]}</option>)}
          </select>
          <Button size="icon" variant="ghost" icon={ArrowDownUp} aria-label="Đảo đơn vị" onClick={() => { setFrom(safeTo); setTo(safeFrom); }} />
          <select value={safeTo} onChange={(e) => setTo(e.target.value)} aria-label="Sang đơn vị" className={INPUT}>
            {g.units.map((u) => <option key={u[0]} value={u[0]}>{u[1]}</option>)}
          </select>
        </div>
        <div className="mt-3 font-display text-3xl tabular-nums text-white" aria-live="polite">
          {formatNumber(convert(group, value, safeFrom, safeTo))} <span className="text-base text-stone-400">{g.units.find((u) => u[0] === safeTo)?.[1]}</span>
        </div>
      </Panel>
      <Panel title="Tất cả đơn vị">
        <ul className="grid gap-1 sm:grid-cols-2">
          {all.map(([u, v]) => (
            <li key={u[0]} className="flex items-center justify-between rounded-lg px-2 py-1 text-sm odd:bg-white/[0.02]">
              <span className="text-stone-400">{u[1]}</span>
              <span className="tabular-nums text-stone-100">{formatNumber(v)}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

/** Thanh "cap nhat ... truoc" + nut tai lai (dung chung cua so Tien ich va trang cong cu). */
function Refresh({ m }) {
  // "x phut truoc" phu thuoc dong ho -> chi hien sau khi mount (HTML may chu va lan hydrate dau giong nhau)
  const [live, setLive] = useState(false);
  useEffect(() => { setLive(true); }, []);
  const at = live ? m.data?.at : null;
  return (
    <Button size="sm" variant="ghost" icon={RefreshCw} busy={m.loading} onClick={m.reload} title={at ? `Cập nhật ${ago(at)}` : ""}>
      {at ? ago(at) : "Tải"}
    </Button>
  );
}

/** Trang /gia-vang: dung DUNG khoi Gia vang cua cua so Tien ich (khong viet lai logic). */
export function GoldTool({ initial = null }) {
  const m = useMarket(initial);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end"><Refresh m={m} /></div>
      <Gold m={m} homeLink />
    </div>
  );
}

/** Trang /ty-gia: dung DUNG khoi Ty gia cua cua so Tien ich. */
export function FxTool({ initial = null }) {
  const m = useMarket(initial);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end"><Refresh m={m} /></div>
      <Fx m={m} homeLink />
    </div>
  );
}

export default function TienIch({ payload, onTab }) {
  const [tab, setTab] = useStoredState("tienich.tab", "vang");
  // Bao tab dang xem cho Sanh -> URL / tieu de trang theo tab (P0-3)
  useEffect(() => { onTab?.(tab); }, [tab, onTab]);
  useEffect(() => {
    if (TABS.some((t) => t.id === payload?.tab)) setTab(payload.tab);
  }, [payload, setTab]);
  const m = useMarket();
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-3 py-2">
        <Segmented label="Mục" value={tab} onChange={setTab} options={TABS} />
        {tab !== "donvi" && <Refresh m={m} />}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {tab === "vang" && <Gold m={m} />}
        {tab === "tygia" && <Fx m={m} />}
        {tab === "donvi" && <Units />}
      </div>
    </div>
  );
}
