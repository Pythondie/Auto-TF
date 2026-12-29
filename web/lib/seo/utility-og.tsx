// Anh Open Graph 1200x630 rieng cho tung tien ich (Monetization buoc 5; Task 57 them /ty-gia, /tu-vi, /ghi-chu): nen xanh dem + trang, ten tien ich, 1 dong mo ta.
// Khong ve so lieu (gia vang / ty gia KHONG hard-code) - chi chu. Font mac dinh cua next/og (Geist) du dau tieng Viet.
import { ImageResponse } from "next/og";
import { SITE_NAME } from "@/lib/seo";

export const UTILITY_OG_SIZE = { width: 1200, height: 630 };

export interface UtilityOg {
  kicker: string;
  title: string;
  line: string;
  chips: string[];
}

/** Noi dung anh OG theo duong dan tien ich (dung chung opengraph-image + twitter-image). */
export const UTILITY_OG: Record<string, UtilityOg> = {
  "/gia-vang": { kicker: "Tài chính hôm nay", title: "Giá vàng hôm nay", line: "SJC, PNJ, nhẫn trơn – cập nhật liên tục, ghi rõ nguồn và giờ", chips: ["Miễn phí", "Có nguồn + giờ", "Cảnh báo biến động"] },
  "/ngay-tot": { kicker: "Lịch vạn sự", title: "Xem ngày tốt", line: "Ngày tốt – xấu, giờ hoàng đạo, việc nên tránh và kết luận rõ ràng", chips: ["Âm lịch", "Giờ hoàng đạo", "Lọc theo tuổi"] },
  "/que-sang": { kicker: "Mỗi sáng một quẻ", title: "Quẻ sáng hôm nay", line: "1 lá Tarot + can chi trong ngày + giờ tốt, nhận lúc 7:00", chips: ["Tarot", "Can chi", "Giờ tốt"] },
  "/tarot": { kicker: "78 lá · miễn phí", title: "Bói bài Tarot online", line: "Xào & rút bài, nhiều kiểu trải, ý nghĩa đầy đủ – chỉ để tham khảo", chips: ["1–10 lá", "Ý nghĩa xuôi / ngược", "Lịch sử rút"] },
  "/ai-viet": { kicker: "Trợ lý viết bằng AI", title: "AI Viết", line: "Caption, tóm tắt, dịch, viết lại – miễn phí 10 lượt mỗi ngày", chips: ["Caption", "Tóm tắt", "Dịch"] },
  // Task 57: 3 trang con thieu anh rieng (truoc dung anh chung cua site). Chi chu - khong so lieu ty gia.
  "/ty-gia": { kicker: "Tài chính hôm nay", title: "Tỷ giá ngoại tệ hôm nay", line: "USD, EUR, JPY, CNY, KRW… so với VND, kèm máy đổi tiền hai chiều", chips: ["Miễn phí", "Có nguồn + giờ", "Đổi tiền hai chiều"] },
  "/tu-vi": { kicker: "Lịch âm · tử vi", title: "Tử vi theo ngày sinh", line: "Mệnh nạp âm, con giáp, tam hợp – tứ hành xung, kèm lịch âm hôm nay", chips: ["Mệnh nạp âm", "Cung phi", "Giờ hoàng đạo"] },
  "/ghi-chu": { kicker: "Lưu trên máy bạn", title: "Ghi chú & Việc cần làm", line: "Đặt hạn, ưu tiên, ghim, tìm kiếm – không cần tài khoản", chips: ["Miễn phí", "Không cần đăng ký", "Dùng với Pomodoro"] },
};

export function utilityOgImage(path: string): ImageResponse {
  const m = UTILITY_OG[path];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 64, color: "#f1f5f9", background: "linear-gradient(160deg, #020617 0%, #0b1736 55%, #1e1b4b 100%)", position: "relative" }}>
        {/* Trang + vai ngoi sao (ban sac xanh dem) */}
        <div style={{ position: "absolute", right: 90, top: 70, width: 150, height: 150, borderRadius: 999, background: "radial-gradient(circle at 35% 35%, #fefce8 0%, #fde68a 55%, #ca8a04 100%)", boxShadow: "0 0 90px 20px rgba(253,230,138,0.25)" }} />
        {[[180, 120], [320, 520], [860, 90], [1040, 420], [700, 560], [980, 300]].map(([x, y]) => (
          <div key={`${x}-${y}`} style={{ position: "absolute", left: x, top: y, width: 4, height: 4, borderRadius: 4, background: "#e2e8f0", opacity: 0.7 }} />
        ))}
        <div style={{ display: "flex", fontSize: 26, letterSpacing: 6, textTransform: "uppercase", color: "#93c5fd" }}>{m?.kicker ?? SITE_NAME}</div>
        <div style={{ display: "flex", flexDirection: "column", maxWidth: 900 }}>
          <div style={{ display: "flex", fontSize: 76, lineHeight: 1.05, fontWeight: 700 }}>{m?.title ?? "Mọi tiện ích trong một trang"}</div>
          {m && <div style={{ display: "flex", marginTop: 22, fontSize: 30, lineHeight: 1.35, color: "#cbd5e1" }}>{m.line}</div>}
          {m && (
            <div style={{ display: "flex", marginTop: 30, gap: 14 }}>
              {m.chips.map((c) => (
                <div key={c} style={{ display: "flex", padding: "10px 22px", borderRadius: 999, border: "1px solid rgba(147,197,253,0.35)", background: "rgba(255,255,255,0.06)", fontSize: 24, color: "#e2e8f0" }}>{c}</div>
              ))}
            </div>
          )}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24, color: "#94a3b8" }}>
          <div style={{ display: "flex" }}>{SITE_NAME}</div>
          <div style={{ display: "flex" }}>diejj.vercel.app{path}</div>
        </div>
      </div>
    ),
    UTILITY_OG_SIZE,
  );
}
