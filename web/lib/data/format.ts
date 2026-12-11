// Dinh dang gio cho nhan nguon / banner du lieu cu. Co dinh mui gio Viet Nam -> HTML may chu va client giong het
// (khong lech hydrate). Dung duoc o client.

const PARTS = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Ho_Chi_Minh",
  hour: "2-digit",
  minute: "2-digit",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hourCycle: "h23",
});

function parts(iso: string): Record<string, string> | null {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  const out: Record<string, string> = {};
  for (const p of PARTS.formatToParts(new Date(t))) out[p.type] = p.value;
  return out;
}

/** "HH:mm dd/MM" (banner du lieu cu, spec v5 1.5). Chuoi rong neu ISO sai. */
export function hhmmDdMm(iso: string): string {
  const p = parts(iso);
  return p ? `${p.hour}:${p.minute} ${p.day}/${p.month}` : "";
}

/** "HH:mm dd/MM/yyyy" (dong "Nguon: ..., cap nhat ...", spec v5 0.4). */
export function hhmmDate(iso: string): string {
  const p = parts(iso);
  return p ? `${p.hour}:${p.minute} ${p.day}/${p.month}/${p.year}` : "";
}

/** "HH:mm, dd/MM/yyyy" (dong "Cập nhật lần cuối: ..." - brief Gia vang). Chuoi rong neu ISO sai. */
export function updatedAt(iso: string): string {
  const p = parts(iso);
  return p ? `${p.hour}:${p.minute}, ${p.day}/${p.month}/${p.year}` : "";
}

/** Noi dung banner bat buoc khi stale. */
export function staleText(iso: string): string {
  const at = hhmmDdMm(iso);
  return at ? `Dữ liệu lúc ${at} (nguồn đang cập nhật lại)` : "Đang dùng dữ liệu cũ (nguồn đang cập nhật lại)";
}
