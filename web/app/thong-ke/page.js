// Bao cao do luong (CHI admin, Monetization buoc 1): luot vao, tien ich, CTA kiem tien, nguon truy cap, waitlist.
// Server component: kiem phien admin (cookie sau OTP Telegram) ngay khi render -> khach chi thay huong dan dang nhap.
import Link from "next/link";
import { cookies, headers } from "next/headers";
import { isAdmin } from "@/lib/server";
import { CTA_IDS, CTA_LABEL, conversionRows } from "@/lib/metrics";
import { metricsReport, utilityTable } from "@/lib/metrics-db";
import { metricsStore } from "@/lib/metrics-server";
import { waitlistStats } from "@/lib/waitlist-db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Thống kê", robots: { index: false, follow: false } };

const RANGES = [7, 30, 90];
const SRC_LABEL = { "truc-tiep": "Trực tiếp / không rõ", "noi-bo": "Nội bộ", khac: "Khác" };
// CSP chan thuoc tinh style inline -> do rong thanh theo 11 nac lop Tailwind co san (0%, 10%, ... 100%)
const BAR = ["w-0", "w-[10%]", "w-[20%]", "w-[30%]", "w-[40%]", "w-1/2", "w-[60%]", "w-[70%]", "w-[80%]", "w-[90%]", "w-full"];
const fmt = (n) => Number(n || 0).toLocaleString("vi-VN");

async function adminRequest() {
  const [c, h] = await Promise.all([cookies(), headers()]);
  return { cookies: { get: (n) => c.get(n) }, headers: h };
}

function Card({ title, children, note }) {
  return (
    <section className="rounded-2xl border border-white/10 bg-black/30 p-4 backdrop-blur">
      <h2 className="text-sm font-semibold text-stone-100">{title}</h2>
      {note && <p className="mt-0.5 text-xs text-stone-400">{note}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Rows({ rows, empty = "Chưa có dữ liệu." }) {
  if (!rows.length) return <p className="text-sm text-stone-400">{empty}</p>;
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <ul className="space-y-1.5">
      {rows.map((r) => (
        <li key={r.key} className="text-sm">
          <div className="flex justify-between gap-3"><span className="truncate text-stone-200">{r.label}</span><span className="tabular-nums text-stone-100">{fmt(r.n)}</span></div>
          <div className="mt-0.5 h-1 rounded-full bg-white/5"><div className={`h-1 rounded-full bg-sky-300/70 ${BAR[Math.round((r.n / max) * 10)]}`} /></div>
        </li>
      ))}
    </ul>
  );
}

export default async function ThongKePage({ searchParams }) {
  const q = await searchParams;
  if (!(await isAdmin(await adminRequest()))) {
    return (
      <main id="noi-dung" className="mx-auto max-w-xl px-4 py-16 pb-[calc(var(--dock-safe,96px)+2rem)] text-center">
        <h1 className="text-xl font-semibold text-stone-100">Thống kê</h1>
        <p className="mt-2 text-sm text-stone-300">Trang này chỉ dành cho quản trị viên.</p>
        <Link href="/tai-khoan" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-white/10 px-4 text-sm text-stone-100 hover:bg-white/15">Đăng nhập admin</Link>
      </main>
    );
  }
  const days = RANGES.includes(Number(q?.days)) ? Number(q.days) : 30;
  let data = null;
  let wl = null;
  let error = "";
  let durable = true;
  try {
    const store = await metricsStore();
    durable = store.durable;
    [data, wl] = await Promise.all([metricsReport(store.exec, days), waitlistStats(store.exec)]);
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }
  const util = data ? utilityTable(data).map((u) => ({ key: u.dim, label: u.label, n: u.n })) : [];
  const cta = CTA_IDS.map((id) => ({ key: id, label: CTA_LABEL[id] || id, n: data?.by?.cta?.find((c) => c.dim === id)?.n || 0 }));
  const conv = data ? conversionRows(data) : null;
  const rate = (r) => (r === null ? "–" : `${r.toLocaleString("vi-VN")}%`);
  const src = (data?.by?.visit || []).slice(0, 15).map((s) => ({ key: s.dim, label: SRC_LABEL[s.dim] || s.dim, n: s.n }));
  const pages = (data?.by?.pv || []).slice(0, 15).map((p) => ({ key: p.dim, label: p.dim, n: p.n }));

  return (
    <main id="noi-dung" className="mx-auto max-w-5xl px-4 py-8 pb-[calc(var(--dock-safe,96px)+2rem)]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-stone-100">Thống kê</h1>
          <p className="text-xs text-stone-400">{data ? `${data.from} → ${data.to} (giờ Việt Nam)` : ""} · Bộ đếm gộp theo ngày, không cookie, không IP.</p>
        </div>
        <nav className="flex gap-1" aria-label="Khoảng thời gian">
          {RANGES.map((d) => (
            <Link key={d} href={`/thong-ke?days=${d}`} aria-current={d === days ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-full px-3 text-sm ${d === days ? "bg-white/15 text-stone-100" : "text-stone-300 hover:bg-white/10"}`}>{d} ngày</Link>
          ))}
        </nav>
      </div>
      {!durable && <p className="mt-3 rounded-xl bg-amber-400/10 px-3 py-2 text-xs text-amber-200">Chưa cấu hình Turso: số liệu đang ở bộ nhớ tạm, mất khi máy chủ khởi động lại.</p>}
      {error && <p className="mt-3 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-200">Chưa đọc được số liệu: {error}</p>}
      {data && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[["Lượt vào", data.totals.visit], ["Lượt xem trang", data.totals.pv], ["Lượt mở tiện ích", data.totals.use], ["Bấm CTA", data.totals.cta]].map(([label, n]) => (
              <div key={label} className="rounded-2xl border border-white/10 bg-black/30 p-3">
                <div className="text-xs text-stone-400">{label}</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-stone-100" data-testid={`metric-${label}`}>{fmt(n)}</div>
              </div>
            ))}
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <Card title="Lượt vào từng tiện ích" note="Mỗi lần mở / chuyển sang tiện ích (kể cả qua link chia sẻ).">
              <Rows rows={util} />
            </Card>
            <Card title="Bấm CTA kiếm tiền" note="Số lần mở form / bấm nút.">
              <Rows rows={cta} />
            </Card>
            <Card title={`Waitlist trong ${days} ngày: ${fmt(conv.waitlistTotal.open)} bấm → ${fmt(conv.waitlistTotal.submit)} đăng ký`}
              note={`Bấm = mở form; đăng ký = gửi thành công (bỏ email kiểm thử). Tỷ lệ chung: ${rate(conv.waitlistTotal.rate)}.`}>
              <table className="w-full text-left text-sm" data-testid="conv-waitlist">
                <thead className="text-xs text-stone-400"><tr><th className="py-1 font-normal">Nguồn</th><th className="py-1 text-right font-normal">Bấm</th><th className="py-1 text-right font-normal">Đăng ký</th><th className="py-1 text-right font-normal">Tỷ lệ</th></tr></thead>
                <tbody>
                  {conv.waitlist.map((r) => (
                    <tr key={r.source} className="border-t border-white/5">
                      <td className="py-1.5 text-stone-200">{r.label}</td>
                      <td className="py-1.5 text-right tabular-nums text-stone-100" data-testid={`conv-open-${r.source}`}>{fmt(r.open)}</td>
                      <td className="py-1.5 text-right tabular-nums text-stone-100" data-testid={`conv-submit-${r.source}`}>{fmt(r.submit)}</td>
                      <td className="py-1.5 text-right tabular-nums text-stone-300">{rate(r.rate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            <Card title={`Ủng hộ trong ${days} ngày`} note="Chỉ đếm lượt bấm (sao chép / chọn số tiền tối đa 1 lần mỗi lần tải trang). Không lưu số tiền, không lưu giao dịch.">
              <dl className="grid grid-cols-2 gap-2 text-sm" data-testid="conv-donate">
                {[["Xem trang /quyen-gop", conv.donate.page, "page"], ["Mở QR trong tiện ích", conv.donate.open, "open"], ["Chọn số tiền", conv.donate.amount, "amount"], ["Sao chép STK / nội dung", conv.donate.copy, "copy"]].map(([label, n, k]) => (
                  <div key={k} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                    <dt className="text-xs text-stone-400">{label}</dt>
                    <dd className="mt-0.5 text-lg font-semibold tabular-nums text-stone-100" data-testid={`conv-donate-${k}`}>{fmt(n)}</dd>
                  </div>
                ))}
              </dl>
            </Card>
            {wl && (
              <Card title={`Waitlist: ${fmt(wl.total)} đăng ký`} note={`Tổng tích lũy (không theo khoảng ngày), không hiện email.${wl.test ? ` Email kiểm thử sau deploy: ${wl.test} (không tính).` : ""}`}>
                <ul className="space-y-2 text-sm">
                  {wl.sources.map((s) => (
                    <li key={s.source}>
                      <div className="flex justify-between gap-3"><span className="text-stone-200">{s.label}</span><span className="tabular-nums text-stone-100" data-testid={`wl-${s.source}`}>{fmt(s.n)}</span></div>
                      <div className="text-xs text-stone-400">{s.plans.map((p) => `${p.label}: ${fmt(p.n)}`).join(" · ")}</div>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            <Card title="Nguồn truy cập" note="Theo trang giới thiệu (chỉ tên miền) hoặc utm_source.">
              <Rows rows={src} />
            </Card>
            <Card title="Trang được xem nhiều">
              <Rows rows={pages} />
            </Card>
          </div>
          {data.daily.length > 0 && (
            <div className="mt-3"><Card title="Theo ngày">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs text-stone-400"><tr><th className="py-1 pr-3 font-normal">Ngày</th><th className="py-1 pr-3 font-normal">Lượt vào</th><th className="py-1 font-normal">Xem trang</th></tr></thead>
                  <tbody>{[...data.daily].reverse().map((d) => <tr key={d.day} className="border-t border-white/5 tabular-nums text-stone-200"><td className="py-1 pr-3">{d.day}</td><td className="py-1 pr-3">{fmt(d.visit)}</td><td className="py-1">{fmt(d.pv)}</td></tr>)}</tbody>
                </table>
              </div>
            </Card></div>
          )}
        </>
      )}
    </main>
  );
}
