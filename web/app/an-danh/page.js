// /an-danh - tai tien ich trinh duyet "Ẩn danh" (xem story Instagram / Facebook khong gui bao "da xem") + huong dan cai chi tiet.
// Noi dung that render tu may chu (khong can JS). Phien ban / quyen doc thang tu manifest.json (khong ghi tay -> khong lech).
// File tai ve: /tai-ve/an-danh-trongdai.zip (dong goi luc build tu web/extension/an-danh).
import Link from "next/link";
import { Download, EyeOff, ShieldCheck } from "lucide-react";
import { CinemaShell } from "../cinema/_ui/ui";
import JsonLd from "../_components/JsonLd";
import { Faq } from "../_components/tools/ToolPage";
import { buttonClass } from "../_ui/Button";
import { pageMeta, SITE_NAME, SITE_URL } from "@/lib/seo";
import { faqLd } from "@/lib/tools/ld";
import { ZIP_NAME } from "@/lib/extension-pack";
import manifest from "@/extension/an-danh/manifest.json";
import CopyText from "./CopyText";

const PATH = "/an-danh";
const DOWNLOAD = `/tai-ve/${ZIP_NAME}`;
const DESCRIPTION = "Tải tiện ích Ẩn danh cho Chrome, Cốc Cốc, Edge: xem story Instagram và Facebook mà không gửi báo “đã xem”. Miễn phí, không thu thập dữ liệu, kèm hướng dẫn cài từng bước.";

export const metadata = pageMeta({ title: "Xem story ẩn danh – tải tiện ích", description: DESCRIPTION, path: PATH, dash: true });
// CSP nonce -> render theo request
export const dynamic = "force-dynamic";

const H2 = "font-heading text-3xl font-semibold text-stone-100";
const CARD = "rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3";

const BROWSERS = [
  { name: "Chrome", url: "chrome://extensions", dev: "Chế độ dành cho nhà phát triển", load: "Tải tiện ích đã giải nén" },
  { name: "Cốc Cốc", url: "coccoc://extensions", dev: "Chế độ dành cho nhà phát triển", load: "Tải tiện ích đã giải nén" },
  { name: "Microsoft Edge", url: "edge://extensions", dev: "Chế độ nhà phát triển (thanh bên trái)", load: "Tải tiện ích đã giải nén (Load unpacked)" },
  { name: "Brave", url: "brave://extensions", dev: "Developer mode", load: "Load unpacked" },
  { name: "Opera", url: "opera://extensions", dev: "Chế độ nhà phát triển (Developer mode)", load: "Load unpacked" },
];

const STEPS = [
  {
    title: "Tải file về máy",
    body: <>Bấm nút <b>Tải tiện ích</b> ở trên. File <code className="font-mono text-stone-100">{ZIP_NAME}</code> sẽ nằm trong thư mục <b>Tải xuống</b> (Downloads).</>,
  },
  {
    title: "Giải nén",
    body: <>Trên Windows, chuột phải vào file và chọn <b>Giải nén tất cả…</b> (Extract All), rồi bấm <b>Giải nén</b>. Trên macOS, bấm đúp vào file. Bạn sẽ được một thư mục <b>an-danh-trongdai</b>, mở ra thấy file <code className="font-mono text-stone-100">manifest.json</code>.</>,
  },
  {
    title: "Để thư mục ở chỗ cố định",
    body: <>Kéo thư mục đó vào chỗ ít đụng tới, ví dụ <b>Tài liệu</b> (Documents). Trình duyệt chạy tiện ích <b>trực tiếp từ thư mục này</b>: cài xong mà xoá, đổi tên hay di chuyển thư mục thì tiện ích sẽ ngừng chạy.</>,
  },
  {
    title: "Mở trang quản lý tiện ích",
    body: <>Bấm vào ô địa chỉ của trình duyệt, dán địa chỉ tương ứng ở bảng bên dưới (bấm vào địa chỉ để sao chép) rồi nhấn <b>Enter</b>. Trình duyệt không cho bấm thẳng liên kết dạng này từ trang web, nên bạn phải tự dán.</>,
  },
  {
    title: "Bật chế độ nhà phát triển",
    body: <>Gạt công tắc <b>Chế độ dành cho nhà phát triển</b> (Developer mode), thường nằm ở <b>góc trên bên phải</b>; riêng Edge nằm ở thanh bên trái. Sau khi bật sẽ hiện thêm một hàng nút.</>,
  },
  {
    title: "Tải tiện ích đã giải nén",
    body: <>Bấm <b>Tải tiện ích đã giải nén</b> (Load unpacked), chọn thư mục <b>an-danh-trongdai</b> ở bước 3 (thư mục <b>có chứa</b> manifest.json), rồi bấm <b>Chọn thư mục</b>. Danh sách sẽ hiện thẻ <b>{manifest.name}</b>.</>,
  },
  {
    title: "Ghim lên thanh công cụ",
    body: <>Bấm biểu tượng <b>mảnh ghép</b> 🧩 cạnh ô địa chỉ, rồi bấm <b>ghim</b> 📌 cạnh “Ẩn danh”. Biểu tượng mặt nạ sẽ hiện trên thanh công cụ. Bấm vào đó để bật / tắt và xem số lần đã chặn.</>,
  },
  {
    title: "Tải lại Instagram / Facebook và thử",
    body: <>Tab Instagram hay Facebook nào đang mở thì nhấn <b>F5</b> để tải lại. Mở một story bất kỳ: góc dưới màn hình hiện <b>“🕵️ Ẩn danh: đã chặn báo ‘đã xem’ story…”</b>, và bộ đếm trong biểu tượng mặt nạ tăng lên. Vậy là đã chạy.</>,
  },
];

const ERRORS = [
  { q: "Báo lỗi “Không tìm thấy tệp kê khai” / “Manifest file is missing”", a: "Bạn chọn nhầm thư mục: thư mục cần chọn phải có file manifest.json nằm ngay bên trong. Nếu giải nén ra hai thư mục lồng nhau cùng tên, hãy chọn thư mục bên trong." },
  { q: "Không thấy nút “Tải tiện ích đã giải nén”", a: "Chưa bật Chế độ dành cho nhà phát triển (bước 5). Bật xong, hàng nút sẽ hiện ra ngay phía trên danh sách tiện ích." },
  { q: "Xem story mà không hiện thông báo “đã chặn”", a: "Tải lại (F5) tab Instagram / Facebook sau khi cài. Mở biểu tượng mặt nạ, kiểm tra công tắc Story Instagram / Story Facebook đang bật. Nếu vẫn không thấy, có thể Meta vừa đổi cách gửi: khi đó đừng coi là ẩn danh, hãy quay lại trang này tải bản mới." },
  { q: "Mở trình duyệt hiện cảnh báo tắt tiện ích ở chế độ nhà phát triển", a: "Một số bản Chrome nhắc mỗi lần mở với tiện ích cài theo cách này. Bấm Giữ lại / đóng thông báo; tiện ích vẫn chạy bình thường." },
  { q: "Tiện ích bị tắt sau khi khởi động lại máy", a: "Thường do thư mục đã bị xoá hoặc di chuyển. Đặt lại thư mục vào chỗ cố định rồi làm lại bước 6." },
];

const FAQ = [
  { q: "Tiện ích có miễn phí không?", a: "Có, hoàn toàn miễn phí. Không có quảng cáo, không cần tài khoản, không có bản trả phí." },
  { q: "Có dùng được trên điện thoại không?", a: "Không. Ứng dụng Instagram / Facebook trên điện thoại không cài được tiện ích. Hãy xem story trên trình duyệt máy tính (instagram.com, facebook.com) khi đã cài tiện ích." },
  { q: "Người đăng story có biết mình xem không?", a: "Khi tiện ích đang bật và hiện thông báo “đã chặn”, yêu cầu báo “đã xem” của bạn không được gửi đi, nên tên bạn không có trong danh sách người xem. Nhưng nếu bạn thả cảm xúc, trả lời hoặc nhắn tin từ story thì người đăng vẫn thấy." },
  { q: "Tiện ích có đọc mật khẩu hay tin nhắn của tôi không?", a: "Không. Tiện ích chỉ chạy trên instagram.com và facebook.com, chỉ chặn đúng yêu cầu báo “đã xem” story, chỉ lưu cài đặt bật / tắt và bộ đếm ngay trên máy bạn, không gửi dữ liệu đi đâu và không có máy chủ." },
  { q: "TikTok thì sao?", a: "TikTok không có story theo kiểu này. Muốn không hiện trong danh sách “ai đã xem hồ sơ”, mở TikTok, vào Hồ sơ → ☰ → Cài đặt và quyền riêng tư → Quyền riêng tư → Lịch sử xem hồ sơ, rồi tắt đi (khi tắt, bạn cũng không xem được ai đã xem mình). Hoặc dùng tiện ích TikTok · Instagram trên web này: chỉ đọc dữ liệu công khai, không dùng tài khoản của bạn." },
  { q: "Vì sao không có trên Chrome Web Store?", a: "Đăng lên cửa hàng của Google phải trả phí, mà web này giữ nguyên tắc 0 đồng. Vì vậy tiện ích được phát hành trực tiếp tại trang này, kèm mã nguồn trong file tải về để ai cũng xem được." },
  { q: "Cập nhật bản mới thế nào?", a: "Tải file mới từ trang này, giải nén và chép đè vào thư mục cũ, rồi vào trang quản lý tiện ích bấm nút tải lại (mũi tên vòng) trên thẻ Ẩn danh. Cài đặt và bộ đếm vẫn giữ nguyên." },
  { q: "Gỡ tiện ích thế nào?", a: "Vào trang quản lý tiện ích, bấm Xoá (Remove) trên thẻ Ẩn danh, rồi xoá thư mục an-danh-trongdai nếu muốn." },
];

const HOST_NAME = (h) => h.replace(/^https:\/\/\*\./, "").replace(/\/\*$/, "");

export default function AnDanhPage() {
  const ld = [
    {
      "@context": "https://schema.org", "@type": "SoftwareApplication", name: manifest.name, softwareVersion: manifest.version,
      applicationCategory: "BrowserApplication", operatingSystem: "Windows, macOS, Linux (Chrome, Cốc Cốc, Edge, Brave, Opera)",
      description: DESCRIPTION, url: `${SITE_URL}${PATH}`, downloadUrl: `${SITE_URL}${DOWNLOAD}`, inLanguage: "vi",
      offers: { "@type": "Offer", price: "0", priceCurrency: "VND" },
    },
    faqLd([...FAQ, ...ERRORS]),
  ];
  return (
    <CinemaShell kicker={`${SITE_NAME} · Tiện ích trình duyệt`} title="Xem story ẩn danh" serif>
      <JsonLd data={ld} />

      <div className="max-w-3xl">
        <p className="text-lg leading-relaxed text-stone-300">
          Tiện ích <b className="text-stone-100">Ẩn danh</b> giúp bạn xem story Instagram và Facebook trên máy tính <b className="text-stone-100">mà người đăng không thấy tên bạn</b> trong danh sách người xem. Miễn phí, không cần tài khoản, không thu thập dữ liệu.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <a href={DOWNLOAD} download className={buttonClass({ variant: "primary" })} data-testid="an-danh-download">
            <Download className="size-4" aria-hidden="true" /> Tải tiện ích (.zip)
          </a>
          <span className="font-mono text-xs text-stone-400">Phiên bản {manifest.version} · Chrome, Cốc Cốc, Edge, Brave, Opera trên máy tính</span>
        </div>
      </div>

      <section className="mt-12" aria-labelledby="cach-h">
        <h2 id="cach-h" className={H2}>Hoạt động thế nào</h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className={CARD}>
            <h3 className="flex items-center gap-2 font-medium text-stone-100"><EyeOff className="size-4" aria-hidden="true" /> Chặn đúng một việc</h3>
            <p className="mt-1 text-sm leading-relaxed text-stone-300">Mỗi lần bạn xem story, trang Instagram / Facebook gửi thêm một yêu cầu riêng lên máy chủ để báo “tài khoản này đã xem”. Tiện ích giữ lại đúng yêu cầu đó và không cho gửi đi. Story vẫn tải và xem bình thường, các phần khác của trang không bị ảnh hưởng.</p>
          </div>
          <div className={CARD}>
            <h3 className="flex items-center gap-2 font-medium text-stone-100"><ShieldCheck className="size-4" aria-hidden="true" /> Quyền tối thiểu</h3>
            <p className="mt-1 text-sm leading-relaxed text-stone-300">
              Chỉ chạy trên {manifest.host_permissions.map(HOST_NAME).join(" và ")}; quyền duy nhất là <code className="font-mono">{manifest.permissions.join(", ")}</code> để nhớ cài đặt bật / tắt và bộ đếm trên máy bạn. Không đọc cookie hay mật khẩu, không có máy chủ, không gửi dữ liệu đi đâu. Mã nguồn nằm sẵn trong file tải về, mở bằng Notepad là đọc được.
            </p>
          </div>
        </div>
        <ul className="mt-4 max-w-3xl list-disc space-y-2 pl-5 text-sm leading-relaxed text-stone-300 marker:text-stone-500">
          <li><b className="text-stone-100">Làm được:</b> xem story Instagram (instagram.com) và story Facebook (facebook.com) mà không gửi báo “đã xem”; có công tắc riêng cho từng loại và bộ đếm số lần đã chặn.</li>
          <li><b className="text-stone-100">Không làm được:</b> ẩn tên khi bạn thả cảm xúc, trả lời hay nhắn tin từ story; chạy trên ứng dụng điện thoại; xem story của tài khoản riêng tư mà bạn chưa được theo dõi.</li>
          <li><b className="text-stone-100">Cần biết:</b> Meta có thể đổi cách gửi bất cứ lúc nào. Hãy coi thông báo “đã chặn” là dấu hiệu đang ẩn danh; không thấy thông báo thì đừng tin là ẩn danh, và quay lại đây tải bản mới.</li>
        </ul>
      </section>

      <section className="mt-12" aria-labelledby="cai-h">
        <h2 id="cai-h" className={H2}>Hướng dẫn cài đặt từng bước</h2>
        <p className="mt-2 max-w-3xl text-sm text-stone-400">Mất khoảng 2 phút. Làm trên máy tính, bằng Chrome, Cốc Cốc, Edge, Brave hoặc Opera.</p>
        <ol className="mt-5 max-w-3xl space-y-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-3">
              <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full border border-white/15 font-mono text-sm text-stone-100">{i + 1}</span>
              <div className="min-w-0">
                <h3 className="font-medium text-stone-100">{s.title}</h3>
                <p className="mt-0.5 text-sm leading-relaxed text-stone-300">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-6 max-w-3xl overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full min-w-[560px] text-left text-sm">
            <caption className="sr-only">Địa chỉ trang tiện ích và tên nút theo trình duyệt</caption>
            <thead className="bg-white/[0.04] text-xs uppercase tracking-wider text-stone-400">
              <tr><th scope="col" className="px-3 py-2">Trình duyệt</th><th scope="col" className="px-3 py-2">Dán vào ô địa chỉ (bước 4)</th><th scope="col" className="px-3 py-2">Công tắc (bước 5)</th><th scope="col" className="px-3 py-2">Nút (bước 6)</th></tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-stone-300">
              {BROWSERS.map((b) => (
                <tr key={b.name}>
                  <th scope="row" className="px-3 py-2 font-medium text-stone-100">{b.name}</th>
                  <td className="px-3 py-2"><CopyText text={b.url} label={`địa chỉ ${b.name}`} /></td>
                  <td className="px-3 py-2">{b.dev}</td>
                  <td className="px-3 py-2">{b.load}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 max-w-3xl text-xs text-stone-500">Tên nút có thể hơi khác tuỳ phiên bản và ngôn ngữ của trình duyệt. Firefox và Safari hiện chưa hỗ trợ.</p>
      </section>

      <section className="mt-12" aria-labelledby="loi-h">
        <h2 id="loi-h" className={H2}>Gặp lỗi khi cài</h2>
        <Faq items={ERRORS} />
      </section>

      <section className="mt-12" aria-labelledby="faq-h">
        <h2 id="faq-h" className={H2}>Câu hỏi thường gặp</h2>
        <Faq items={FAQ} />
      </section>

      <section className="mt-12 max-w-3xl" aria-labelledby="lienquan-h">
        <h2 id="lienquan-h" className={H2}>Tiện ích liên quan</h2>
        <p className="mt-3 text-sm leading-relaxed text-stone-300">
          Muốn xem hồ sơ, video, Reels, bình luận của tài khoản TikTok / Instagram công khai mà không cần đăng nhập? Dùng{" "}
          <Link href="/mang-xa-hoi" prefetch={false} className="text-accent-300 underline-offset-4 hover:underline">Tra cứu TikTok, Instagram</Link>.
        </p>
        <p className="mt-6 text-xs leading-relaxed text-stone-500">
          Tiện ích độc lập, không liên kết với Meta (Instagram, Facebook) hay TikTok. Chỉ dùng cho tài khoản của chính bạn và tôn trọng quyền riêng tư của người khác.
        </p>
      </section>
    </CinemaShell>
  );
}
