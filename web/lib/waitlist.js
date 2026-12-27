// Waitlist do nhu cau (Monetization buoc 2-4) - ham THUAN dung chung client (form), server (API) va kiem thu.
// CHUA thu tien, CHUA gui email tu dong: chi ghi nhan email + goi quan tam theo tung nguon de dem so dang ky.
// Du lieu toi thieu: email (chu thuong), nguon, goi, thoi diem. Khong ten, khong so dien thoai, khong IP.

/** Nguon waitlist -> tieu de + cac goi quan tam (id on dinh - dung lam khoa thong ke). */
export const WAITLIST_SOURCES = Object.freeze({
  "aiviet-premium": {
    label: "AI Viết Premium",
    plans: [
      { id: "le", label: "Mua lượt lẻ", hint: "Trả theo lượt khi cần" },
      { id: "thang", label: "Gói tháng", hint: "Dùng thoải mái cả tháng" },
    ],
  },
  "tarot-report": {
    label: "Báo cáo Tarot chuyên sâu",
    plans: [
      { id: "le", label: "Từng báo cáo", hint: "Mua khi có câu hỏi lớn" },
      { id: "thang", label: "Gói tháng", hint: "Nhiều báo cáo mỗi tháng" },
    ],
  },
  "ngaytot-report": {
    label: "Báo cáo Ngày tốt cá nhân hóa",
    plans: [
      { id: "le", label: "Từng báo cáo", hint: "Cho 1 việc lớn (cưới, khai trương…)" },
      { id: "thang", label: "Gói tháng", hint: "Lịch tốt/xấu riêng mỗi tháng" },
    ],
  },
  "gold-alert": {
    label: "Cảnh báo giá vàng qua email",
    plans: [
      { id: "bien-dong", label: "Khi giá biến động mạnh", hint: "Chỉ báo lúc tăng/giảm đáng kể" },
      { id: "hang-ngay", label: "Tóm tắt mỗi sáng", hint: "1 email/ngày" },
    ],
  },
});

export const WAITLIST_IDS = Object.freeze(Object.keys(WAITLIST_SOURCES));
/** Email kiem thu cua smoke test sau deploy - duoc dem RIENG, khong lam sai so dang ky that. */
export const TEST_EMAIL_DOMAIN = "kiem-thu.diejj.vercel.app";

export function normalizeEmail(raw) {
  const s = String(raw ?? "").trim().toLowerCase();
  if (s.length < 6 || s.length > 254) return null;
  return /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(s) ? s : null;
}

export const isTestEmail = (email) => String(email || "").endsWith(`@${TEST_EMAIL_DOMAIN}`);

/** Kiem dau vao form -> { ok: true, email, source, plan } | { ok: false, error }. */
export function parseWaitlist(body) {
  const source = String(body?.source || "");
  const def = WAITLIST_SOURCES[source];
  if (!def) return { ok: false, error: "Nguồn đăng ký không hợp lệ." };
  const email = normalizeEmail(body?.email);
  if (!email) return { ok: false, error: "Email chưa đúng định dạng." };
  const plan = String(body?.plan || "");
  if (!def.plans.some((p) => p.id === plan)) return { ok: false, error: "Hãy chọn gói bạn quan tâm." };
  return { ok: true, email, source, plan };
}

/** Che email khi bao admin: "nguyenvana@gmail.com" -> "ng…a@gmail.com". */
export function maskEmail(email) {
  const [user = "", domain = ""] = String(email || "").split("@");
  const head = user.slice(0, 2);
  const tail = user.length > 3 ? user.slice(-1) : "";
  return `${head}…${tail}@${domain}`;
}
