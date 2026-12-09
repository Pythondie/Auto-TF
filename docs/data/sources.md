# Nguồn dữ liệu (v5 Phase 0.1)

Khảo sát lúc **2026-12-09 14:11 UTC**. Nguồn: workflow `.github/workflows/data-probe.yml` chạy `web/scripts/data-probe.sh` trên GitHub runner (máy chủ ở Mỹ, Cloudflare `cf-ray …-DFW`), cùng loại máy chủ nước ngoài như Vercel. Mỗi nguồn được gọi **đúng 1 lần**, UA `diejj-bot/1.0 (+https://diejj.vercel.app)`, không có Referer, không xoay UA. Mẫu đầy đủ của các nguồn **đang dùng** nằm ở `docs/data/samples/` (`gold-pnj.json`, `gold-xau.json`, `gold-sjc-403.html`, `fx-vcb.xml`, `fx-er-api.json`, `interest-vietinbank.html`, `interest-agribank.html`, `interest-agribank-page.html`); đó là mẫu thật dùng để kiểm thử parser. Bảng đo, header của mọi nguồn và 4 KB đầu của các nguồn không dùng nằm ở `docs/data/samples/probe/`.

> Vercel của site chạy ở region **sin1** (Singapore, xem `web/vercel.json`). Chưa đo được trực tiếp từ sin1 vì sandbox không có Internet và Hobby không chạy job tùy ý. Lỗi 403 của SJC là thử thách chống bot của Cloudflare (`cf_chl_opt`), không phải chặn theo quốc gia, nên rất có thể sin1 cũng bị chặn. Cần xác nhận lại bằng log `[data]` trên bản preview.

## 1. Nguồn đang có trong code (trước v5)

| resource | file đang gọi | URL nguồn | method | auth? | tần suất nguồn cho phép | timeout hiện tại | có fallback? |
|---|---|---|---|---|---|---|---|
| gold (SJC) | `web/lib/market.js` ← `/api/market`, `lib/tools/market-cache.js` | https://sjc.com.vn/GoldPrice/Services/PriceService.ashx | GET | không | không công bố | 6 s (`/api/market`), 5 s (SSR) | dùng chung bản đệm cũ ≤ 24 giờ trong bộ nhớ instance (`/api/market`), SSR thì không |
| gold (PNJ) | như trên | https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=00 | GET | không | không công bố | 6 s / 5 s | như trên |
| gold (thế giới) | như trên | https://api.gold-api.com/price/XAU | GET | không | không công bố (free, không key) | 6 s / 5 s | như trên |
| fx | như trên | https://open.er-api.com/v6/latest/USD | GET | không | cập nhật 1 lần/ngày, khuyến nghị ≤ 1 lần/giờ | 6 s / 5 s | như trên |
| fx (spec) | **chưa có trong code** | https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx | GET | không | ~1 req/5 phút (chính file XML ghi: *"Only one request every 5 minutes!"*) | — | — |
| interest | **chưa có trong code**, `/lai-suat` chưa tồn tại | — | — | — | — | — | — |
| tv-channel | `web/lib/tv/channels.ts` → `web/app/_lib/iptv.js` (**trình duyệt** tải, 0 byte qua Vercel) | iptv-org (github.io / jsDelivr / raw.githubusercontent), Free-TV/IPTV (jsDelivr / raw) | GET playlist M3U, phát bằng HLS hoặc iframe | không | CDN công khai | 8 s mỗi mirror | có: nhiều mirror + IndexedDB 12 giờ |
| tv-health | `web/lib/tv/health.ts` ← `/api/tv/health` | URL luồng của từng kênh | HEAD, rồi GET Range | không | — | 4 s mỗi URL | — |

Nguồn khác ngoài 3 trụ dữ liệu (không đổi trong v5): Telegram Bot API (`lib/telegram.js`, `lib/server.js`), Gemini/OpenRouter (`lib/gemini.js`, `lib/openrouter.js`), Google Trends RSS + Reddit (`lib/trend-slang.js`), TMDB (`lib/tmdb.js` cho `/cinema`), ảnh nền (`lib/wallpapers.js`).

## 2. Kết quả đo từ máy chủ nước ngoài (`docs/data/samples/probe/report.tsv`)

| tên mẫu | URL | HTTP | loại trả về | KB | thời gian | ghi chú |
|---|---|---|---|---|---|---|
| gold-sjc-ashx | sjc.com.vn/GoldPrice/Services/PriceService.ashx (GET và POST) | **403** | HTML | 5,5 | 0,38 s | **Bị chặn: Cloudflare challenge** ("Just a moment…") |
| gold-sjc-xml | sjc.com.vn/xml/tygiavang.xml | **403** | HTML | 5,5 | 0,07 s | **Bị chặn: Cloudflare challenge** |
| gold-pnj | edge-api.pnj.io/…/get-gold-price?zone=00 | 200 | JSON | 1,9 | 0,83 s | Có dòng "Vàng miếng SJC 999.9" do PNJ niêm yết; giá tính bằng nghìn đồng/chỉ |
| gold-xau | api.gold-api.com/price/XAU | 200 | JSON | 0,2 | 0,49 s | USD/oz |
| gold-doji-xml | update.giavang.doji.vn/banggia/doji_92411/92411 | 404 | HTML | 0,3 | 2,0 s | Đường dẫn cũ, không còn dùng được |
| gold-btmc-nokey | api.btmc.vn/api/BTMCAPI/getpricebtmc | timeout | — | 0 | 15 s | Cần key, không dùng (vi phạm "không auth") |
| gold-html-webgia / giavang.org | webgia.com/gia-vang/, giavang.org | 200 | **HTML** | 85 / 57 | 1,9 / 1,7 s | Trang tổng hợp lại của bên thứ ba, **không dùng** (không phải nguồn gốc) |
| fx-vcb-xml | portal.vietcombank.com.vn/…/pXML.aspx | 200 | **XML** | 2,5 | 0,56 s | 20 mã `<Exrate CurrencyCode Buy Transfer Sell>`; "-" = không giao dịch tiền mặt |
| fx-er-api | open.er-api.com/v6/latest/USD | 200 | JSON | 2,9 | 0,29 s | Tỷ giá trung bình thị trường |
| interest-vcb | portal.vietcombank.com.vn/…/pListLaiSuat.aspx | timeout | — | 0 | 15 s | Không phản hồi từ nước ngoài |
| interest-vcb-khcn | vietcombank.com.vn/vi-VN/KHCN/Cong-cu-tien-ich/KHCN---Lai-suat | 200 | **HTML** | 284 | 2,0 s | Bảng do JS nạp sau (HTML chỉ có tiêu đề) → **không dùng được bằng fetch** |
| interest-vietinbank-khcn | vietinbank.vn/ca-nhan/cong-cu-tien-ich/lai-suat-khcn | 200 | **HTML** | 263 | 0,46 s | Bảng "Kỳ hạn / VND / USD / EUR" render sẵn ở máy chủ → **dùng** |
| interest-agribank-tg | agribank.com.vn/vn/lai-suat-tien-gui | 200 | **HTML** | 93 | 2,0 s | Trang khung; bảng nạp bằng `$('.tab1').load('/wcm/connect/…/lai-suat-cn?…')` |
| interest-agribank-fragment | agribank.com.vn/wcm/connect/ttkhac/lai-suat/lai-suat-cn?… | 200 | **HTML** | 54 | 2,3 s | Mảnh HTML có bảng "Kì hạn / VND / USD / EUR" → **dùng** |
| interest-acb | acb.com.vn/lai-suat-tien-gui | 200 | **HTML** | 454 | 7,1 s | Có 7 bảng phức tạp (nhiều sản phẩm, nhiều kiểu trả lãi). Chưa dùng ở lượt này |
| interest-bidv | bidv.com.vn/ServicesBIDV/InterestDetailServlet | 301 → http | — | 0 | 1,9 s | Chuyển hướng về http, không có dữ liệu |
| interest-html-webgia | webgia.com/lai-suat/ | 200 | **HTML** | 139 | 2,4 s | Trang tổng hợp lại của bên thứ ba, **không dùng** |

**Tóm tắt**
- **Bị chặn từ máy chủ nước ngoài (403 / Cloudflare challenge):** SJC (cả `PriceService.ashx` và `tygiavang.xml`). Bản production hiện tại gần như không bao giờ có giá SJC chính chủ. Không vượt chặn (spec 0.4): SJC chỉ giữ làm nguồn dự phòng và có circuit breaker riêng.
- **Trả HTML thay vì JSON/XML:** toàn bộ nguồn lãi suất (VietinBank, Agribank, VCB, ACB). Parser regex được kiểm thử trên mẫu đã lưu `docs/data/samples/interest-*.html` (`web/tests/data-adapters.test.mjs`).
- **Trả XML:** Vietcombank tỷ giá.
- **JSON:** PNJ, gold-api.com, open.er-api.com.

## 3. Nguồn dùng trong v5 Phase 1 (`web/lib/data/adapters/*`)

| resource | thứ tự nguồn | request/lượt làm mới | TTL cache | ENV ghi đè URL (kiểm thử nguồn chết) |
|---|---|---|---|---|
| gold | 1) PNJ (trong nước) → 2) SJC (trong nước, chỉ gọi khi PNJ lỗi) · 3) gold-api.com XAU (thế giới, luôn gọi) | 2 | 10 phút | `DATA_GOLD_PNJ_URL`, `DATA_GOLD_SJC_URL`, `DATA_GOLD_XAU_URL` |
| fx | 1) Vietcombank XML (mua/chuyển khoản/bán) · 2) open.er-api (tỷ giá trung bình, bù các mã VCB không có) | 2 | 15 phút | `DATA_FX_VCB_URL`, `DATA_FX_ER_URL` |
| interest | VietinBank (HTML) · Agribank (mảnh HTML) | 2 | 6 giờ | `DATA_INTEREST_VIETINBANK_URL`, `DATA_INTEREST_AGRIBANK_URL` |

Đặt giá trị `off` để tắt hẳn một nguồn. Đặt URL sai (ví dụ `https://invalid.example`) để kiểm thử trường hợp nguồn chết.

### 3.1 Lớp bảo vệ khi nguồn lỗi (Phase 1)

| lớp | hành vi | file |
|---|---|---|
| CDN | `/api/data/*`: `public, s-maxage=TTL, stale-while-revalidate=TTL×4`; khi stale: `s-maxage=60` | `web/lib/data/http.ts` |
| Data Cache | `unstable_cache` theo resource, tag `data:<resource>`, revalidate = TTL | `web/lib/data/cache.ts` |
| single-flight | 1 lượt gọi nguồn / resource / instance; giữ kết quả thành công thêm 3s | `web/lib/data/single-flight.ts` |
| circuit breaker | theo resource và theo nguồn (`gold:pnj`…): 3 lỗi liên tiếp → mở 10 phút → 1 lần half-open | `web/lib/data/circuit.ts` |
| fetcher | timeout 5s, retry 1 lần chỉ khi lỗi mạng/5xx, UA `diejj-bot/1.0` | `web/lib/data/fetcher.ts` |
| last-good | file commit `web/data/last-good/<resource>.json` (Phase 2: DB trước) | `web/lib/data/last-good.ts` |

Số đo trước/sau: `docs/v5/phase1/metrics.md`.
