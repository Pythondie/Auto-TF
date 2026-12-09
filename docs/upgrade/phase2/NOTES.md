# Phase 2: Kiến trúc SEO, mỗi tool một route riêng

## Đã làm

| Hạng mục | File |
|---|---|
| Registry (nguồn duy nhất cho tool và cụm: slug, title, description, cluster, keywords, icon, nội dung) | `web/lib/tools/registry.ts` |
| JSON-LD: WebApplication + FAQPage + BreadcrumbList; trang cụm dùng CollectionPage + ItemList | `web/lib/tools/ld.ts` |
| Metadata Next (title, description, canonical, OG, Twitter, keywords) sinh từ registry | `web/lib/tools/meta.js` |
| Danh sách sitemap (trang tĩnh + cụm có tool + tool) | `web/lib/tools/sitemap.ts`, `web/app/sitemap.ts` |
| robots: index toàn site trừ `/api/`, `/admin`, `/arcade/play`, `/settings/` | `web/app/robots.ts` |
| Cache giá dùng chung cho `/gia-vang` và `/ty-gia` (Data Cache 10 phút) | `web/lib/tools/market-cache.js` |
| Template trang tool, trang cụm và khung trang (thanh kính + breadcrumb) | `web/app/_components/tools/{ToolPage,ClusterPage,ToolShell}.js` |
| Route | `/gia-vang` (viết lại theo template), `/ty-gia` (mới), `/tai-chinh` (cụm), `/anh-pdf` (cụm, noindex khi chưa có tool) |
| Tool dùng lại đúng component trong cửa sổ Tiện ích | `TienIch.js`: export `GoldTool` / `FxTool`, nhận `initial` từ server |
| Link từ trang chủ và chân trang | `HomeScreen.js` (Giá vàng, Tỷ giá), `SiteFooter.js` (Công cụ tài chính) |
| Kiểm thử quy tắc nội dung | `web/tests/tools-registry.test.mjs` (8 test) |

## Số đo

Sitemap tăng từ 9 lên 11 URL, gồm `/ty-gia` và `/tai-chinh`. `/gia-vang` đã có trong sitemap từ trước. `/anh-pdf` nằm ngoài
sitemap và để noindex cho tới khi có tool đầu tiên ở Phase 4; registry tự bật lại khi đó.

Audit dưới đây đọc HTML server trả về, không chạy JS:

| Trang | title (ký tự) | description | h1 | canonical | JSON-LD | Số chữ |
|---|---|---|---|---|---|---|
| `/gia-vang` | 51 | 149 | 1 | `/gia-vang` | WebApplication + FAQPage (7, khớp 7 `<details>`) + BreadcrumbList | 979 |
| `/ty-gia` | 47 | 157 | 1 | `/ty-gia` | WebApplication + FAQPage (6/6) + BreadcrumbList | 848 |
| `/tai-chinh` | 50 | 158 | 1 | `/tai-chinh` | CollectionPage + BreadcrumbList | 500 |
| `/anh-pdf` | 49 | 155 | 1 | `/anh-pdf` (noindex) | CollectionPage + BreadcrumbList | 435 |

- Trên toàn bộ 12 trang (11 trong sitemap + `/anh-pdf`): 0 cặp trùng title, 0 cặp trùng description, 0 trang có 2 h1.
- Overflow ở 390px: 0 trên `/gia-vang`, `/ty-gia`, `/tai-chinh`, `/anh-pdf`.
- Số vùng `backdrop-filter`: trang tool có 2 (nav + khung tool); trang cụm có 1. FAQ và thẻ liên kết là bề mặt đặc (`lg-flat`).
- Nội dung không phụ thuộc JS: h1, mô tả, hướng dẫn, FAQ (`<details>`) và liên kết đều có trong HTML server. Bảng giá
  cũng được render sẵn khi server đã lấy được giá.
- Kiểm tra nội dung tự động (`tools-registry.test.mjs`):
  - title có cả tên site ≤ 60 ký tự, description 140–160;
  - mô tả 80–120 chữ, 3–5 bước, 5–8 FAQ, mỗi câu trả lời 40–80 chữ;
  - 4–6 liên kết liên quan, tổng ≥ 600 chữ, trang cụm ≥ 290 chữ;
  - không trùng nhau, không có chữ "phim".

## Giới hạn

- **Rich Results Test** của Google không truy cập được từ sandbox (chỉ ra được GitHub/npm). Thay vào đó, test kiểm cấu
  trúc schema.org (`@context`, `@type`, FAQ khớp từng câu, breadcrumb dùng URL tuyệt đối). Cần chạy Rich Results Test
  trên preview URL.
- **Ảnh chụp** dùng dữ liệu mẫu cho `/api/market` (lấy từ `tests/tien-ich.test.mjs`) vì sandbox không ra được nguồn giá.
  Mỗi ảnh có nhãn "Dữ liệu mẫu" ở góc.
- Danh sách 12 route trong §2.1 gồm cả tool của Phase 3 (lãi suất, vay, lương, BHXH, thuế) và Phase 4 (ảnh/PDF). Các
  tool đó chưa tồn tại nên chưa có route. Phase 2 dựng hạ tầng và chuyển 2 tool tài chính đang có; Phase 3 và 4 chỉ cần
  thêm mục vào registry cùng 1 file `page.js`.

## Ảnh

- `gia-vang-390-full.png`, `gia-vang-1440.png`, `gia-vang-1440-full.png`
- `ty-gia-390.png`, `ty-gia-1440.png`
- `tai-chinh-390-full.png`, `tai-chinh-1440.png`
