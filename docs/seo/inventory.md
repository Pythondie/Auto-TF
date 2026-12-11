# Inventory route + tool (v5 Phase 0.3, đầu vào Phase 3)

Lập lúc 2026-12-09 tại commit `9f45a87`. Nguồn: `find web/app -name "page.*"`, `web/lib/tools/{registry,sitemap}.ts`, `web/app/_apps/registry.js`.

## 1. Route trang hiện có

| route | loại | index? | trong sitemap? | dữ liệu động | ghi chú |
|---|---|---|---|---|---|
| `/` | Desktop (cửa sổ + Dock) | có | có (1.0) | Lời sấm mỗi ngày | Mọi tool dạng cửa sổ mở từ đây |
| `/gia-vang` | Tool SEO (registry `TOOLS`) | có | có | gold (+ fx để quy đổi) | v4 Phase 2 |
| `/ty-gia` | Tool SEO (registry `TOOLS`) | có | có | fx | v4 Phase 2. Câu "18 ngoại tệ" chưa đối chiếu lại với nguồn VCB (20 mã, xem `docs/data/sources.md`) |
| `/tai-chinh` | Cụm (registry `CLUSTERS`) | có | có | — | Liên kết tới `/gia-vang`, `/ty-gia` |
| `/anh-pdf` | Cụm | **noindex** (chưa có tool) | không | — | |
| `/tu-vi` | Trang công cụ | có | có | lịch âm, tính sẵn (24 giờ) | `toolPageLd` |
| `/cinema`, `/cinema/[id]` | Rạp phim + kênh TV | có (`/cinema`) | `/cinema` | TMDB, iptv-org | **Module TV: giữ nguyên** |
| `/arcade` (+ `/arcade/play` iframe) | Trò chơi | có | có | — | |
| `/gioi-thieu`, `/quyen-gop`, `/chinh-sach-bao-mat`, `/dieu-khoan` | Tĩnh | có | có | — | Không đổi text |
| `/settings`, `/settings/theme`, `/tai-khoan` | Tài khoản | noindex | không | — | |
| `/lai-suat` | **chưa có** | — | — | interest | Phase 1 chỉ có `/api/data/interest`; trang thuộc Phase 3 |

Sitemap hiện có 11 URL (8 `STATIC_PAGES` + `/tai-chinh` + 2 tool), là 1 file đơn, chưa phải sitemap index.

## 2. Tool chỉ có trong cửa sổ (modal), chưa có route riêng

| app (`_apps/registry.js`) | tab / chức năng | đã có route? | ứng viên Phase 3 |
|---|---|---|---|
| `tienich`: Giá vàng · Tỷ giá · Đổi đơn vị | Giá vàng | có `/gia-vang` | `/gia-vang/[tinh-thanh]` ×63 |
| | Tỷ giá | có `/ty-gia` | `/ty-gia/[ngoai-te]`, `/ty-gia/[ngoai-te]/[ngan-hang]` |
| | Đổi đơn vị | **chưa** | (ngoài 3 trụ v5, để sau) |
| `huyenhoc`: Tử vi · Tarot · Kinh Dịch | Tử vi | có `/tu-vi` (lịch ngày) | — |
| | Phong thủy, Tarot, Kinh Dịch, Ngày tốt, Hợp tuổi, Giải mộng, Nhật ký | **chưa** | ngoài 3 trụ v5 |
| `aiwrite`: AI Viết | — | **chưa** | ngoài phạm vi |
| `notes`: Ghi chú, `pomodoro`, `calculator`: Máy tính | — | **chưa** | ngoài phạm vi |
| `cinema`, `phone`, `deals`, `vault`, `system`, `automation` | — | `cinema` có route, các app còn lại là công cụ cá nhân hoặc admin | không index |

## 3. Đầu vào cho Phase 3 (programmatic)

- Dữ liệu thật có sẵn sau Phase 1: gold (PNJ + thế giới, SJC khi mở được), fx (20 mã VCB có mua/CK/bán + mã thêm từ open.er-api), interest (VietinBank, Agribank theo kỳ hạn).
- `/ty-gia/[ngoai-te]/[ngan-hang]` và `/lai-suat/[ngan-hang]`: hiện chỉ có **1 ngân hàng cho tỷ giá** (VCB) và **2 ngân hàng cho lãi suất**. Muốn đủ dày theo ngưỡng 3.6 thì cần thêm nguồn ngân hàng công khai ở Phase 3. Không sinh trang cho ngân hàng chưa có dữ liệu thật.
- `/gia-vang/[tinh-thanh]`: nguồn hiện có không có giá theo tỉnh (PNJ `zone=00`). Phase 3 phải dùng dữ liệu thật theo vùng (nếu nguồn có) hoặc noindex. Không nhân bản cùng một bảng giá cho 63 trang.
