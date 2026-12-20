# SEO hàng loạt + AdSense (Task 47 – phần 2/3)

Thu nhập từ quảng cáo trên **trang dữ liệu** của web. GitHub Actions chỉ chụp dữ liệu (snapshot mỗi giờ) và báo công cụ tìm kiếm (IndexNow) – đúng điều khoản GitHub (Actions phục vụ chính repo này, không bán / cho thuê tài nguyên).

## Trang lưu trữ theo ngày (mới)

| URL | Nội dung | Nguồn |
| --- | --- | --- |
| `/gia-vang/ngay` | Mục lục mọi ngày có bảng giá vàng, nhóm theo tháng | `data_snapshot` resource `gold` |
| `/gia-vang/ngay/<dd-mm-yyyy>` | Giá mua/bán 8 loại vàng chốt cuối ngày, so với ngày có số liệu liền trước, quy đổi vàng thế giới theo USD VCB cùng ngày, biểu đồ SJC 30 ngày | `gold` + `fx` (USD) |
| `/ty-gia/ngay` | Mục lục ngày có bảng tỷ giá | `fx` |
| `/ty-gia/ngay/<dd-mm-yyyy>` | ~20 ngoại tệ Vietcombank (mua TM / CK / bán), so ngày trước, USD tại BIDV / Techcombank / VietinBank cùng ngày, biểu đồ USD 30 ngày | `fx` + `fxbank` |

- Mỗi ngày có bản chụp thật → 1 trang; không có → **404** (không nội suy, không bịa số). Ngày tương lai → 404 không đọc DB.
- Dùng chung `PageModel` 9 khối + `ProgPage` của trang programmatic → JSON-LD (Breadcrumb, WebPage, FAQPage, Dataset), canonical, ngưỡng **450 chữ / 6 con số** (thiếu → noindex).
- Cache: ngày đã qua 1 ngày (`unstable_cache`), hôm nay / danh sách ngày 10 phút. Truy vấn đi qua chỉ mục mới `data_snapshot_day_idx (resource, captured_day)`.
- Sitemap: file mới `/sitemap-lich-su.xml` (index thành 6 file) – chỉ **ngày đã qua**, `lastmod` = cuối ngày đó (giờ VN).
- Quy mô: mỗi năm +730 trang (365 vàng + 365 tỷ giá), tự tăng theo kho lịch sử, không cần sửa code.

Code: `web/lib/seo/programmatic/daily.ts` (thuần), `daily-db.ts` (SQL thuần), `daily-server.ts` (cache), `web/app/{gia-vang,ty-gia}/ngay/`, `web/app/_components/prog/DayHub.js`. Test: `web/tests/seo-daily.test.mjs`.

## IndexNow (Bing, Yandex, Seznam, Naver)

- `.github/workflows/indexnow.yml` – 00:40 giờ VN mỗi ngày gửi 2 trang ngày vừa kết thúc + mục lục + trang dữ liệu chính (chỉ URL trả 200).
- Chạy tay với `all=true` để gửi toàn bộ URL trong `sitemap-lich-su/gia-vang/ty-gia/lai-suat` (≤ 10.000).
- Khoá công khai: `web/public/<key>.txt` (IndexNow yêu cầu file ở gốc site; khoá không phải bí mật).
- Google không dùng IndexNow → Google đọc `/sitemap.xml` (khai báo trong `robots.txt`, Search Console).

## AdSense (TẮT mặc định)

1. Đăng ký <https://adsense.google.com> với site `diejj.vercel.app` (Google thường yêu cầu tên miền riêng / đủ nội dung – nên gắn tên miền riêng trước khi nộp).
2. Đặt ENV trên Vercel rồi redeploy:
   - `ADSENSE_CLIENT=ca-pub-XXXXXXXXXXXXXXXX` → nạp Auto ads trên mọi trang dùng `ToolShell` (công cụ, trang dữ liệu, trang theo ngày) + bật `/ads.txt`.
   - `ADSENSE_SLOT=XXXXXXXXXX` (tuỳ chọn) → thêm 1 ô quảng cáo cố định trong trang dữ liệu (`ProgPage`, sau biểu đồ).
3. Trong AdSense bật **Privacy & messaging → GDPR** (CMP của Google, không cần code) cho người dùng EEA/UK.

- Chính sách quyền riêng tư tự đổi nội dung khi `ADSENSE_CLIENT` có giá trị (cookie quảng cáo Google, link tắt cá nhân hoá).
- **Không** hiển thị trong app Google Play / Microsoft Store (`html[data-ch]` → loader bỏ qua, ô quảng cáo `[data-store-hide]`).
- CSP không đổi: loader inline mang nonce, `'strict-dynamic'` cho phép script AdSense; `frame-src https:` / `img-src https:` đã có. Ô quảng cáo không dùng style inline.
- Giá trị ENV sai định dạng → coi như tắt (không bao giờ chèn chuỗi tuỳ ý vào script).
