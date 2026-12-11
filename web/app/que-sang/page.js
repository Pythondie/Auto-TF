// /que-sang - trang huong dan + que sang HOM NAY render san tu may chu (gio Viet Nam). Cung ham morningReading voi
// tab Nhat ky va thong bao 07:00 -> noi dung trang khop dung que nguoi dung thay trong ung dung (ban chung, chua theo tuoi).
import { BookHeart } from "lucide-react";
import GuidePage, { H2 } from "../_components/guide/GuidePage";
import { pageMeta } from "@/lib/seo";
import { guideByPath } from "@/lib/guides";
import { morningReading, vnDate } from "@/lib/morning";

const GUIDE = guideByPath("/que-sang");
const DESCRIPTION = "Quẻ sáng mỗi ngày: một lá Tarot kèm thông điệp, lời khuyên và tóm tắt ngày tốt – xấu theo lịch vạn sự, giờ hoàng đạo. Miễn phí, xem ngay trên trình duyệt, có thể bật nhắc lúc 7:00.";

export const metadata = pageMeta({ title: GUIDE.name, description: DESCRIPTION, path: GUIDE.path, dash: true });
// Que doi theo ngay (gio VN) + JSON-LD can nonce CSP -> render theo request
export const dynamic = "force-dynamic";

const USES = [
  { title: "Bắt đầu ngày mới có định hướng", text: "Mỗi sáng một lá Tarot (xuôi hoặc ngược) với 3 từ khóa, thông điệp và một lời khuyên ngắn để bạn suy ngẫm trước khi làm việc." },
  { title: "Biết nhanh ngày tốt hay xấu", text: "Quẻ kèm can chi của ngày, Hoàng đạo / Hắc đạo, mức đánh giá chung và các giờ hoàng đạo – không cần mở lịch vạn niên riêng." },
  { title: "Cá nhân hóa theo tuổi", text: "Nhập ngày sinh trong mục Tử vi, quẻ sáng trong ứng dụng sẽ tính riêng cho tuổi bạn và cảnh báo khi ngày xung tuổi." },
  { title: "Nhật ký xem bói", text: "Các lần rút Tarot, gieo quẻ Kinh Dịch, giải mộng, hợp tuổi, xem ngày đều được lưu lại trên máy để xem lại, ghi chú và đánh dấu sao." },
];

const STEPS = [
  "Bấm “Mở tiện ích”: Sảnh sẽ mở cửa sổ Tử vi · Tarot · Kinh Dịch ở mục Nhật ký, quẻ sáng của hôm nay nằm trên cùng.",
  "Đọc lá bài, thông điệp và lời khuyên; phần dưới cho biết can chi, mức tốt – xấu và giờ hoàng đạo của ngày.",
  "Muốn quẻ theo tuổi: chuyển sang mục Tử vi, nhập ngày sinh rồi quay lại Nhật ký.",
  "Bấm “Bật quẻ sáng 7:00” để nhận thông báo mỗi sáng trên trình duyệt (có thể tắt bất cứ lúc nào), hoặc đăng ký Bản tin sáng qua Telegram / email.",
];

const NOTES = [
  "Lá bài được chọn ngẫu nhiên có định trước theo ngày: cùng một ngày, mọi người (chưa nhập tuổi) thấy cùng một quẻ.",
  "Thông báo 7:00 dùng Web Push của trình duyệt; trên iPhone cần thêm trang vào Màn hình chính trước.",
  "Nhật ký lưu trong trình duyệt của bạn; xóa dữ liệu trình duyệt sẽ mất nhật ký.",
];

const FAQ = [
  { q: "Quẻ sáng có mất phí không?", a: "Không. Xem quẻ, nhật ký và thông báo 7:00 đều miễn phí, không cần tài khoản." },
  { q: "Vì sao quẻ trong ứng dụng khác với trang này?", a: "Trang này hiển thị quẻ chung của ngày. Khi bạn đã nhập ngày sinh trong mục Tử vi, ứng dụng tính quẻ riêng theo tuổi nên lá bài có thể khác." },
  { q: "Quẻ đổi lúc mấy giờ?", a: "Quẻ đổi lúc 0:00 theo giờ Việt Nam (UTC+7), bất kể bạn đang ở múi giờ nào." },
];

function Fact({ label, children }) {
  return (
    <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
      <dt className="text-xs text-stone-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-stone-100">{children}</dd>
    </div>
  );
}

export default function QueSangPage() {
  const r = morningReading(vnDate());
  const { card, day } = r;
  const pad = (n) => String(n).padStart(2, "0");
  return (
    <GuidePage
      guide={GUIDE}
      description={DESCRIPTION}
      intro="Quẻ sáng là một lá Tarot của ngày, kèm thông điệp, lời khuyên và tóm tắt ngày tốt – xấu theo lịch vạn sự. Xem trong vài giây mỗi sáng, ngay trên trình duyệt."
      icon={BookHeart}
      uses={USES}
      steps={STEPS}
      notes={NOTES}
      faq={FAQ}
      related={["/ngay-tot", "/tu-vi", "/nhan-tin", "/ghi-chu"]}
      features={["Lá Tarot mỗi ngày", "Tóm tắt ngày tốt – xấu", "Giờ hoàng đạo", "Thông báo 7:00", "Nhật ký xem bói"]}
      category="LifestyleApplication"
      disclaimer="Nội dung quẻ, Tarot và ngày tốt chỉ mang tính tham khảo; không thay thế lời khuyên chuyên môn."
    >
      <section className="mt-10" aria-labelledby="homnay-h" data-testid="que-today">
        <h2 id="homnay-h" className={H2}>Quẻ sáng hôm nay · {day.solar.weekday}, {pad(day.solar.d)}/{pad(day.solar.m)}/{day.solar.y}</h2>
        <div className="mt-4 flex max-w-3xl flex-col gap-4 sm:flex-row">
          <span className="aspect-[7/12] w-28 shrink-0 overflow-hidden rounded-xl bg-black ring-1 ring-white/30">
            {/* webp tinh da toi uu san, tai lazy. <picture><img> thay next/image: next/image chen style="color:transparent"
                -> vi pham CSP style-src (khong 'unsafe-inline') tren production, Best Practices 93 */}
            <picture>
              <img src={card.img} alt={`Lá ${card.name}${card.reversed ? " (ngược)" : ""}`} width={112} height={192} loading="lazy" decoding="async"
                className={`h-full w-full object-cover ${card.reversed ? "rotate-180" : ""}`} />
            </picture>
          </span>
          <div className="min-w-0">
            <h3 className="text-xl text-stone-100">{card.name}{card.reversed && <span className="ml-1 text-sm text-red-300">(ngược)</span>}</h3>
            <p className="mt-1 text-sm text-stone-400">{card.keywords.join(" · ")}</p>
            <p className="mt-3 text-base leading-relaxed text-stone-300">{card.text}</p>
            <p className="mt-2 text-base leading-relaxed text-stone-300"><span className="text-stone-100">Lời khuyên:</span> {card.advice}</p>
          </div>
        </div>
        <dl className="mt-5 grid max-w-3xl grid-cols-1 gap-2 sm:grid-cols-2">
          <Fact label="Ngày">{day.canChi} · {day.level.label}</Fact>
          <Fact label="Âm lịch">{day.lunar.day}/{day.lunar.month}{day.lunar.leap ? " (nhuận)" : ""}</Fact>
          <Fact label="Hoàng đạo / Hắc đạo">{day.than.good ? "Hoàng đạo" : "Hắc đạo"} {day.than.name}</Fact>
          <Fact label="Giờ hoàng đạo">{day.goodHours.map((h) => `${h.chi} (${h.hours})`).join(", ")}</Fact>
        </dl>
      </section>
    </GuidePage>
  );
}
