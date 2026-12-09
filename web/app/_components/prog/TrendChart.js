// Bieu do duong 30 ngay ve SAN tu server (SVG thuan, 0 byte JS client). Truc X theo NGAY THAT (ngay thieu du lieu
// de trong khoang cach, khong them diem gia), cham tron = ngay co so lieu. Mo ta day du nam o <title>/<desc> + doan
// tom tat ben duoi (spec: noi dung khong phu thuoc JS / hinh anh).
const W = 640;
const H = 220;
const PAD = { l: 8, r: 8, t: 18, b: 26 };

const dayNum = (d) => Date.parse(`${d}T00:00:00Z`) / 86400000;
const fmt = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
const short = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

export default function TrendChart({ chart }) {
  const pts = chart.points;
  if (pts.length < 2) return null;
  const x0 = dayNum(pts[0].date);
  const span = Math.max(1, dayNum(pts[pts.length - 1].date) - x0);
  let lo = Math.min(...pts.map((p) => p.value));
  let hi = Math.max(...pts.map((p) => p.value));
  if (hi === lo) { hi += Math.abs(hi) * 0.01 || 1; lo -= Math.abs(lo) * 0.01 || 1; }
  const x = (d) => PAD.l + ((dayNum(d) - x0) / span) * (W - PAD.l - PAD.r);
  const y = (v) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const min = pts.reduce((a, b) => (b.value < a.value ? b : a));
  const max = pts.reduce((a, b) => (b.value > a.value ? b : a));
  const last = pts[pts.length - 1];
  return (
    <figure className="mt-4">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby="bd-t bd-d" className="h-auto w-full text-accent-300">
        <title id="bd-t">{chart.label}</title>
        <desc id="bd-d">{chart.summary}</desc>
        <line x1={PAD.l} x2={W - PAD.r} y1={y(max.value)} y2={y(max.value)} stroke="rgba(255,255,255,0.08)" strokeDasharray="4 4" />
        <line x1={PAD.l} x2={W - PAD.r} y1={y(min.value)} y2={y(min.value)} stroke="rgba(255,255,255,0.08)" strokeDasharray="4 4" />
        <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {pts.map((p) => <circle key={p.date} cx={x(p.date)} cy={y(p.value)} r="2.5" fill="currentColor" />)}
        <text x={x(max.date)} y={y(max.value) - 6} textAnchor="middle" className="fill-stone-400 text-[11px]">{fmt.format(max.value)}</text>
        <text x={x(min.date)} y={Math.min(H - PAD.b + 12, y(min.value) + 14)} textAnchor="middle" className="fill-stone-400 text-[11px]">{fmt.format(min.value)}</text>
        <text x={PAD.l} y={H - 6} className="fill-stone-500 text-[11px]">{short(pts[0].date)}</text>
        <text x={W - PAD.r} y={H - 6} textAnchor="end" className="fill-stone-500 text-[11px]">{short(last.date)}</text>
      </svg>
      <figcaption className="mt-1 text-xs text-stone-500">{chart.label}</figcaption>
    </figure>
  );
}
