// /ngay-tot - trang huong dan Xem ngay tot + du lieu that tinh tu may chu (gio Viet Nam): danh gia hom nay va
// vai ngay tot sap toi cho cac viec hay hoi (cung thuat toan lib/ngay-tot voi tab Ngay tot trong ung dung).
import { CalendarDays } from "lucide-react";
import GuidePage, { H2 } from "../_components/guide/GuidePage";
import { pageMeta } from "@/lib/seo";
import { PAGE_SEO } from "@/lib/page-seo";
import { guideByPath } from "@/lib/guides";
import { ACTIVITIES, dayAdvice, dayDetail, findGoodDays } from "@/lib/ngay-tot";
import { vnToday } from "@/lib/tool-pages";

const GUIDE = guideByPath("/ngay-tot");
const DESCRIPTION = "Xem ngày tốt xấu theo lịch vạn sự: trực, sao, Hoàng đạo / Hắc đạo, ngày kỵ và giờ hoàng đạo. Gợi ý ngày tốt cho cưới hỏi, khai trương, chuyển nhà, động thổ, xuất hành – miễn phí, có lọc theo tuổi.";

export const metadata = pageMeta({ ...PAGE_SEO[GUIDE.path], path: GUIDE.path });
export const dynamic = "force-dynamic";

const PICK = ["cuoi", "khaitruong", "nhaptrach"];

const USES = [
  { title: "Chọn ngày cho việc lớn", text: `Tìm ngày hợp cho ${ACTIVITIES.length} loại việc: ${ACTIVITIES.map((a) => a.label.toLowerCase()).join(", ")}.` },
  { title: "Lịch tháng có tô màu", text: "Xem cả tháng với ngày âm lịch, ngày tốt – xấu tô màu theo mức đánh giá; bấm vào một ngày để xem chi tiết." },
  { title: "Lọc theo tuổi", text: "Nhập ngày sinh để loại ngày xung tuổi và cộng điểm cho ngày tam hợp, lục hợp, nạp âm sinh mệnh." },
  { title: "Giờ hoàng đạo trong ngày", text: "Mỗi ngày có 6 khung giờ hoàng đạo; ứng dụng liệt kê các khung giờ này cho ngày bạn chọn, kèm hướng xuất hành và tuổi hợp – xung." },
];

const STEPS = [
  "Bấm “Mở tiện ích”: Sảnh mở cửa sổ Tử vi · Tarot · Kinh Dịch ở mục Ngày tốt.",
  "Chọn việc cần làm (cưới hỏi, khai trương, chuyển nhà…) và khoảng thời gian muốn tìm.",
  "Nhập ngày sinh nếu muốn loại ngày xung tuổi; danh sách ngày được xếp theo điểm từ cao xuống thấp.",
  "Bấm vào một ngày để xem lý do: trực, sao, Hoàng đạo / Hắc đạo, ngày kỵ (Tam Nương, Nguyệt Kỵ…) và giờ tốt.",
];

const NOTES = [
  "Điểm ngày (0–10) là cách tổng hợp các yếu tố truyền thống của lịch vạn sự, không phải dự đoán chắc chắn.",
  "Ngày phạm Tam Nương, Nguyệt Kỵ, Dương Công Kỵ bị loại khỏi gợi ý cho cưới hỏi, khai trương, động thổ, chuyển nhà, xuất hành.",
  "Ngày được tính theo giờ Việt Nam (UTC+7).",
];

const FAQ = [
  { q: "Cách tính điểm ngày tốt dựa trên gì?", a: "Kết hợp Hoàng đạo / Hắc đạo, 12 trực, 28 sao, quan hệ can chi của ngày và các ngày kỵ; mỗi việc có danh sách trực nên chọn và nên tránh riêng." },
  { q: "Có cần đăng nhập không?", a: "Không. Lịch và điểm ngày tính ngay trên trình duyệt, ngày sinh bạn nhập chỉ lưu trên máy. Chỉ khi bấm “AI xem ngày này” mới gửi ngày, con giáp và hành mệnh lên máy chủ (khách có 3 lượt AI mỗi ngày)." },
  { q: "Xem ngày khác với trang Tử vi thế nào?", a: "Trang Tử vi tập trung vào mệnh, con giáp và lịch âm hôm nay; Xem ngày tốt giúp chọn ngày cho một việc cụ thể trong nhiều tuần tới." },
];

const pad = (n) => String(n).padStart(2, "0");
const dmy = (s) => `${s.weekday}, ${pad(s.d)}/${pad(s.m)}/${s.y}`;

export default function NgayTotPage() {
  const today = vnToday();
  const day = dayDetail(today);
  const adv = dayAdvice(day);
  const from = new Date(today.y, today.m - 1, today.d);
  const picks = PICK.map((id) => ({ act: ACTIVITIES.find((a) => a.id === id), days: findGoodDays(id, { from, days: 30, limit: 3 }) }));
  return (
    <GuidePage
      guide={GUIDE}
      description={DESCRIPTION}
      intro="Xem ngày tốt giúp bạn chọn ngày cho cưới hỏi, khai trương, chuyển nhà hay đi xa dựa trên lịch vạn sự truyền thống: trực, sao, Hoàng đạo / Hắc đạo, ngày kỵ và giờ hoàng đạo."
      icon={CalendarDays}
      uses={USES}
      steps={STEPS}
      notes={NOTES}
      faq={FAQ}
      related={["/que-sang", "/tarot", "/tu-vi", "/gia-vang", "/ghi-chu"]}
      features={["Chọn ngày theo việc", "Lịch tháng tốt – xấu", "Lọc theo tuổi", "Giờ hoàng đạo", "Ngày kỵ"]}
      category="LifestyleApplication"
      disclaimer="Thông tin ngày tốt, giờ hoàng đạo chỉ mang tính tham khảo theo quan niệm dân gian; hãy cân nhắc hoàn cảnh thực tế khi quyết định."
    >
      <section className="mt-10" aria-labelledby="homnay-h" data-testid="ngaytot-today">
        <h2 id="homnay-h" className={H2}>Hôm nay · {dmy(day.solar)}</h2>
        <p className="mt-3 max-w-3xl text-base leading-relaxed text-stone-300">
          Ngày {day.canChi} (âm lịch {day.lunar.day}/{day.lunar.month}{day.lunar.leap ? " nhuận" : ""}): <span className="text-stone-100">{day.level.label}</span>, điểm {day.score.toLocaleString("vi-VN")}/10.
          {" "}{day.than.good ? "Hoàng đạo" : "Hắc đạo"} {day.than.name}, trực {day.truc.name}, sao {day.sao.name} ({day.sao.good ? "tốt" : "xấu"}).
          {day.ky.length > 0 && <> Phạm {day.ky.map((k) => k.name).join(", ")}.</>}
        </p>
        {adv.note && <p className="mt-2 max-w-3xl text-sm text-red-200/90">{adv.note}</p>}
        <p className="mt-2 max-w-3xl text-sm text-stone-400">Giờ hoàng đạo: {day.goodHours.map((h) => `${h.chi} (${h.hours})`).join(", ")}.</p>
        <p className="mt-3 max-w-3xl rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-base text-stone-100" data-testid="ngaytot-verdict">
          <span className="font-semibold">Kết luận cuối · </span>{adv.verdict.text}
        </p>
      </section>

      <section className="mt-10" aria-labelledby="sapToi-h" data-testid="ngaytot-upcoming">
        <h2 id="sapToi-h" className={H2}>Ngày tốt trong 30 ngày tới</h2>
        <p className="mt-2 max-w-3xl text-sm text-stone-400">Gợi ý chung (chưa lọc theo tuổi), xếp theo điểm. Mở tiện ích để lọc theo tuổi và xem thêm việc khác.</p>
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {picks.map(({ act, days }) => (
            <div key={act.id} className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
              <h3 className="font-medium text-stone-100">{act.label}</h3>
              {days.length ? (
                <ul className="mt-2 space-y-1.5 text-sm text-stone-300">
                  {days.map(({ detail, score }) => (
                    <li key={detail.jd} className="flex justify-between gap-3">
                      <span>{pad(detail.solar.d)}/{pad(detail.solar.m)} · {detail.canChi}</span>
                      <span className="font-mono tabular-nums text-stone-400">{score.toLocaleString("vi-VN")}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-stone-400">Chưa có ngày đạt từ 6 điểm trong 30 ngày tới.</p>
              )}
            </div>
          ))}
        </div>
      </section>
    </GuidePage>
  );
}
