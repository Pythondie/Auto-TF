"use client";

// Huyen hoc: Tu vi (lich am, menh, van trinh hom nay) · Phong thuy (cung phi Bat trach, huong, mau) · Tarot · Kinh Dich
// · Ngay tot (lich van su) · Hop tuoi · Giai mong · Nhat ky (+ que sang 07:00). Cac muc nang tai rieng khi mo tab.
// Tinh toan tren trinh duyet (lib/lunar, lib/tuvi, lib/tarot) - ngay sinh khong roi may. Tarot nam o TarotReader.js
// (dung chung voi trang /tarot = app "Tarot Oi").
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookHeart, CalendarDays, CloudMoon, Coins, Compass, HeartHandshake, MoonStar, Sparkles, Star, Sunrise } from "lucide-react";
import { lunarInfo } from "@/lib/lunar";
import { dailyFortune } from "@/lib/tuvi";
import { useStoredState } from "../_lib/storage";
import { fadeVariants } from "../_components/motion";
import { EmptyState } from "../_ui/States";
import Tarot from "./TarotReader";
import { lazyModule, useLazy } from "../_lib/lazy";
import { Panel, ProfileForm, Row, Segmented, useProfile } from "./huyen-ui";

const TABS = [
  { id: "tuvi", label: "Tử vi", icon: MoonStar },
  { id: "phongthuy", label: "Phong thủy", icon: Compass },
  { id: "tarot", label: "Tarot", icon: Sparkles },
  { id: "kinhdich", label: "Kinh Dịch", icon: Coins },
  { id: "ngaytot", label: "Ngày tốt", icon: CalendarDays },
  { id: "hoptuoi", label: "Hợp tuổi", icon: HeartHandshake },
  { id: "giaimong", label: "Giải mộng", icon: CloudMoon },
  { id: "quesang", label: "Quẻ sáng", icon: Sunrise },
  { id: "nhatky", label: "Nhật ký", icon: BookHeart },
];

function Stars({ n, label }) {
  return (
    <span role="img" aria-label={`${label}: ${n}/5 sao`} className="inline-flex gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} aria-hidden="true" className={`size-3.5 ${i <= n ? "fill-amber-300 text-amber-300" : "text-stone-600"}`} strokeWidth={1.5} />
      ))}
    </span>
  );
}

// ------------------------------------------------------------------ Tu vi
function TodayCard() {
  const info = useMemo(() => lunarInfo(new Date()), []);
  const { solar, lunar } = info;
  return (
    <Panel title="Lịch âm hôm nay">
      <div className="flex items-center gap-3">
        <div className="grid size-16 shrink-0 place-items-center rounded-2xl border border-accent-400/25 bg-accent-400/[0.06] text-center">
          <div>
            <div className="font-display text-2xl leading-none text-accent-200">{lunar.day}</div>
            <div className="mt-1 text-[10px] text-stone-400">tháng {lunar.month}{lunar.leap ? " nhuận" : ""}</div>
          </div>
        </div>
        <div className="min-w-0 text-sm leading-relaxed text-stone-300">
          <div className="text-stone-100">{solar.day}/{solar.month}/{solar.year} · Ngày {info.dayName}</div>
          <div>Tháng {info.monthName} · Năm {info.yearName}</div>
          <div className="text-xs text-stone-500">Nạp âm ngày: {info.dayNapAm.name} ({info.dayNapAm.meaning})</div>
        </div>
      </div>
      <div className="mt-2 text-xs text-stone-400">
        <span className="text-stone-500">Giờ hoàng đạo: </span>
        {info.luckyHours.map((h) => `${h.chi} (${h.hours})`).join(" · ")}
      </div>
    </Panel>
  );
}

function TuVi({ form, setForm, p }) {
  const [day, setDay] = useState("today");
  const fortune = useMemo(() => {
    if (!p) return null;
    const d = new Date();
    if (day === "tomorrow") d.setDate(d.getDate() + 1);
    return dailyFortune(p, d);
  }, [p, day]);

  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="flex flex-col gap-3">
        <TodayCard />
        <Panel title="Thông tin của bạn">
          <ProfileForm value={form} onChange={setForm} />
          {p ? (
            <div className="mt-3 divide-y divide-white/[0.05]">
              <Row k="Năm âm lịch">{p.canChi} · tuổi {p.conGiap}</Row>
              <Row k="Ngày âm">{p.lunar.day}/{p.lunar.month}{p.lunar.leap ? " (nhuận)" : ""}/{p.lunar.year}</Row>
              <Row k="Mệnh">{p.menh.name} – {p.menh.meaning}</Row>
              <Row k={`Tính cách (${p.menh.element})`}>{p.element.trait}</Row>
              <Row k="Tam hợp · Lục hợp">{p.relations.tamHop.join(", ")} · {p.relations.lucHop}</Row>
              <Row k="Tứ hành xung">{p.relations.xung.join(", ")}</Row>
              <Row k="Cung hoàng đạo">{p.sign.name} ({p.sign.element}) – {p.sign.trait}</Row>
              {p.beforeTet && <p className="pt-2 text-xs text-amber-300/80">Bạn sinh trước Tết nên tuổi tính theo năm âm lịch trước đó.</p>}
            </div>
          ) : (
            <p className="mt-3 text-xs text-stone-500">Nhập ngày sinh để xem mệnh, tuổi và vận trình. Dữ liệu chỉ lưu trên máy bạn.</p>
          )}
        </Panel>
      </div>

      <Panel title="Vận trình">
        {!fortune ? (
          <EmptyState compact icon={MoonStar} title="Chưa có ngày sinh" description="Điền ngày sinh bên cạnh để xem vận trình hôm nay." />
        ) : (
          <AnimatePresence mode="wait">
            <motion.div key={day + form.birth + form.gender} variants={fadeVariants} initial="hidden" animate="show" exit="exit" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <Segmented label="Ngày xem" value={day} onChange={setDay} options={[{ id: "today", label: "Hôm nay" }, { id: "tomorrow", label: "Ngày mai" }]} />
                <span className="font-display text-2xl text-amber-200" title="Điểm trung bình">{fortune.overall}<span className="text-sm text-stone-500">/5</span></span>
              </div>
              <ul className="space-y-1 text-xs text-stone-400">
                <li>Ngày <b className="font-medium text-stone-200">{fortune.dayName}</b>: {fortune.reasons[0]}.</li>
                <li>{fortune.reasons[1]}.</li>
              </ul>
              <div className="flex flex-col gap-2">
                {fortune.cats.map((c) => (
                  <div key={c.id} className="rounded-xl border border-white/[0.05] bg-black/20 px-3 py-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-stone-200">{c.label}</span>
                      <Stars n={c.stars} label={c.label} />
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-stone-400">{c.text}</p>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-white/[0.03] p-2"><div className="text-stone-500">Màu may mắn</div><div className="mt-0.5 text-stone-100">{fortune.color.join(", ")}</div></div>
                <div className="rounded-xl bg-white/[0.03] p-2"><div className="text-stone-500">Con số</div><div className="mt-0.5 text-stone-100">{fortune.number}</div></div>
                <div className="rounded-xl bg-white/[0.03] p-2"><div className="text-stone-500">Hướng tốt</div><div className="mt-0.5 text-stone-100">{fortune.direction}</div></div>
              </div>
              <p className="rounded-xl border border-accent-400/20 bg-accent-400/[0.05] px-3 py-2 text-sm italic text-accent-100">“{fortune.advice}”</p>
            </motion.div>
          </AnimatePresence>
        )}
      </Panel>
    </div>
  );
}

// ------------------------------------------------------------------ Phong thuy
const GRID = ["Tây Bắc", "Bắc", "Đông Bắc", "Tây", null, "Đông", "Tây Nam", "Nam", "Đông Nam"];

function PhongThuy({ form, setForm, p }) {
  if (!p) {
    return (
      <Panel>
        <ProfileForm value={form} onChange={setForm} />
        <EmptyState compact icon={Compass} title="Cần ngày sinh để tính cung phi" description="Cung mệnh Bát Trạch phụ thuộc năm sinh âm lịch và giới tính." />
      </Panel>
    );
  }
  const bt = p.baTrach;
  const byDir = Object.fromEntries([...bt.good.map((g) => [g.dir, { ...g, good: true }]), ...bt.bad.map((b) => [b.dir, { ...b, good: false }])]);
  const el = p.element;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="flex flex-col gap-3">
        <Panel title="Cung mệnh">
          <ProfileForm value={form} onChange={setForm} />
          <div className="mt-3 divide-y divide-white/[0.05]">
            <Row k="Cung phi">{bt.name} ({bt.element}) · số {bt.kua}</Row>
            <Row k="Nhóm">{bt.group}</Row>
            <Row k="Mệnh năm sinh">{p.menh.name} ({p.menh.element})</Row>
          </div>
        </Panel>
        <Panel title="La bàn Bát Trạch">
          <div className="mx-auto grid max-w-[300px] grid-cols-3 gap-1.5" role="list" aria-label="Hướng tốt và xấu">
            {GRID.map((dir, i) => {
              if (!dir) {
                return (
                  <div key="c" className="grid aspect-square place-items-center rounded-xl border border-accent-400/25 bg-accent-400/[0.06] text-center">
                    <div><Compass className="mx-auto size-5 text-accent-300" aria-hidden="true" /><div className="mt-1 text-[11px] text-stone-300">{bt.name}</div></div>
                  </div>
                );
              }
              const d = byDir[dir];
              return (
                <div
                  key={dir}
                  role="listitem"
                  title={d.meaning}
                  className={`flex aspect-square flex-col items-center justify-center rounded-xl border p-1 text-center ${d.good ? "border-emerald-400/30 bg-emerald-400/[0.07]" : "border-blood-500/30 bg-blood-500/[0.07]"}`}
                >
                  <span className="text-[11px] text-stone-400">{dir}</span>
                  <span className={`text-xs font-medium ${d.good ? "text-emerald-200" : "text-red-300"}`}>{d.name}</span>
                </div>
              );
            })}
          </div>
        </Panel>
      </div>
      <div className="flex flex-col gap-3">
        <Panel title="Hướng tốt">
          <ul className="space-y-1.5">
            {bt.good.map((g) => (
              <li key={g.name} className="text-sm"><b className="font-medium text-emerald-200">{g.dir}</b> <span className="text-stone-400">– {g.name}: {g.meaning}</span></li>
            ))}
          </ul>
        </Panel>
        <Panel title="Hướng nên tránh">
          <ul className="space-y-1.5">
            {bt.bad.map((b) => (
              <li key={b.name} className="text-sm"><b className="font-medium text-red-300">{b.dir}</b> <span className="text-stone-400">– {b.name}: {b.meaning}</span></li>
            ))}
          </ul>
        </Panel>
        <Panel title={`Màu sắc & con số (mệnh ${p.menh.element})`}>
          <Row k="Màu bản mệnh">{el.colors.join(", ")}</Row>
          <Row k="Màu tương sinh (rất tốt)">{el.support.join(", ")}</Row>
          <Row k="Màu nên hạn chế">{el.avoid.join(", ")}</Row>
          <Row k="Con số hợp">{el.numbers.join(", ")}</Row>
        </Panel>
      </div>
    </div>
  );
}


// Kinh Dich (mo phong xu 3D + am va dap tong hop) tai rieng: chi nap khi mo tab / luc ranh, khong lam nang Tarot
const kinhDich = lazyModule(() => import("./KinhDich"));

const LAZY_TABS = {
  kinhdich: kinhDich,
  ngaytot: lazyModule(() => import("./NgayTot")),
  hoptuoi: lazyModule(() => import("./HopTuoi")),
  giaimong: lazyModule(() => import("./GiaiMong")),
  nhatky: lazyModule(() => import("./NhatKy")),
  quesang: lazyModule(() => import("./NhatKy").then((m) => m.QueSang)),
};

function LazyTab({ id, ...props }) {
  const Comp = useLazy(LAZY_TABS[id], true);
  if (!Comp) return <div aria-busy="true" aria-label="Đang tải" className="ui-skel h-[420px] w-full rounded-2xl" />;
  return <Comp {...props} />;
}

export default function HuyenHoc({ payload, onTab }) {
  const [tab, setTab] = useStoredState("huyenhoc.tab", TABS.some((t) => t.id === payload?.tab) ? payload.tab : "tuvi");
  // Bao tab dang xem cho Sanh -> URL / tieu de trang theo tab (P0-3)
  useEffect(() => { onTab?.(tab); }, [tab, onTab]);
  const [form, setForm, p] = useProfile();
  // Mo tu bang lenh voi tab cu the (payload.tab) -> uu tien hon tab da luu
  useEffect(() => {
    if (TABS.some((t) => t.id === payload?.tab)) setTab(payload.tab);
  }, [payload, setTab]);
  // nap truoc Kinh Dich luc ranh -> bam tab la hien ngay
  useEffect(() => {
    const ric = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500));
    const cancel = window.cancelIdleCallback || clearTimeout;
    const id = ric(() => { kinhDich.get().catch(() => {}); }, { timeout: 4000 });
    return () => cancel(id);
  }, []);
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-3 py-2">
        <Segmented label="Mục" value={tab} onChange={setTab} options={TABS} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {tab === "tuvi" && <TuVi form={form} setForm={setForm} p={p} />}
        {tab === "phongthuy" && <PhongThuy form={form} setForm={setForm} p={p} />}
        {tab === "tarot" && <Tarot />}
        {LAZY_TABS[tab] && <LazyTab key={tab} id={tab} form={form} setForm={setForm} p={p} payload={payload} onTab={setTab} />}
      </div>
    </div>
  );
}
