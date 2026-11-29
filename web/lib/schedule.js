// Thoi gian & lich chay. Dung chung server + client (KHONG chua bi mat).
//
// Cron cua GitHub Actions luon tinh theo UTC. Giao dien hien thi theo gio Viet Nam (GMT+7).
// Viet Nam khong co gio mua he -> dung offset co dinh: ket qua giong nhau tren server va client
// (khong phu thuoc mui gio / locale cua may, tranh lech khi hydrate).

export const TZ_LABEL = "GMT+7";
const OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const pad = (n) => String(n).padStart(2, "0");

function local(input) {
  const ms = typeof input === "number" ? input : Date.parse(input);
  if (!Number.isFinite(ms)) return null;
  const t = new Date(ms + OFFSET_MS);
  return {
    y: t.getUTCFullYear(), mo: t.getUTCMonth() + 1, d: t.getUTCDate(),
    h: t.getUTCHours(), mi: t.getUTCMinutes(), s: t.getUTCSeconds(),
  };
}

/** "22:07" hoac "22:07:05" (GMT+7) */
export function formatTime(input, { seconds = false } = {}) {
  const p = local(input);
  if (!p) return "—";
  return `${pad(p.h)}:${pad(p.mi)}${seconds ? `:${pad(p.s)}` : ""}`;
}

/** "22:07 · 29/11" (GMT+7) */
export function formatDateTime(input, { year = false } = {}) {
  const p = local(input);
  if (!p) return "—";
  return `${pad(p.h)}:${pad(p.mi)} · ${pad(p.d)}/${pad(p.mo)}${year ? `/${p.y}` : ""}`;
}

/** 45s · 3m 05s · 1h 02m */
export function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) return "—";
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${pad(s % 60)}s`;
  return `${Math.floor(m / 60)}h ${pad(m % 60)}m`;
}

export function timeAgo(input, now = Date.now()) {
  const ms = Date.parse(input);
  if (!Number.isFinite(ms)) return "";
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return `${s} giây trước`;
  if (s < 3600) return `${Math.floor(s / 60)} phút trước`;
  if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`;
  return `${Math.floor(s / 86400)} ngày trước`;
}

/** Thoi luong cua 1 run: da xong = updated - started; dang chay = now - started. */
export function runDuration(run, now = Date.now()) {
  if (!run?.startedAt) return null;
  const start = Date.parse(run.startedAt);
  const end = run.status === "completed" ? Date.parse(run.updatedAt) : now;
  return Number.isFinite(start) && Number.isFinite(end) ? Math.max(0, end - start) : null;
}

/**
 * Mo ta lich chay cua 1 automation.
 * Ho tro cron "M H * * *" (hang ngay) va "M * * * *" (hang gio); dang khac hien nguyen van.
 */
export function describeSchedule(automation, now = Date.now()) {
  if (automation.trigger === "manual") {
    return { kind: "manual", label: "Chạy thủ công", hint: "Chỉ chạy khi bấm Chạy Ngay" };
  }
  if (automation.trigger === "push") {
    return { kind: "push", label: "Mỗi lần push lên main", hint: "Tự chạy khi có commit mới" };
  }
  const cron = String(automation.cron || "").trim();
  const m = /^(\d{1,2})\s+(\d{1,2}|\*)\s+\*\s+\*\s+\*$/.exec(cron);
  if (!m) return { kind: "cron", label: cron || "—", cron, tz: "UTC" };

  const minute = Number(m[1]);
  const today = new Date(now);
  if (m[2] === "*") {
    let next = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate(), today.getUTCHours(), minute);
    if (next <= now) next += 60 * 60 * 1000;
    return { kind: "cron", label: `Phút ${pad(minute)} mỗi giờ`, tz: TZ_LABEL, cron, next };
  }

  const hourUtc = Number(m[2]);
  const localMinutes = (hourUtc * 60 + minute + OFFSET_MS / 60000) % 1440;
  let next = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate(), hourUtc, minute);
  if (next <= now) next += DAY_MS;
  return {
    kind: "cron",
    label: `${pad(Math.floor(localMinutes / 60))}:${pad(localMinutes % 60)} hằng ngày`,
    tz: TZ_LABEL,
    cron,
    next,
  };
}
