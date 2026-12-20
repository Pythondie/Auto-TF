# Liquid Glass v5: hệ chuyển động và hoàn thiện bề mặt kính

Phần này mở rộng hệ kính có sẵn (`web/app/glass.css`, spec v4): thêm token, không viết lại. Nội dung, tính năng, route và thứ tự thông tin giữ nguyên.

## Token đã thêm (`web/app/glass.css`, khối `:root, [data-theme]`)

| Nhóm | Token | Giá trị |
|---|---|---|
| Chuyển động | `--ease-spring` (đã có, `globals.css`) | lò xo thật bằng `linear()`, vượt khoảng 8% |
| | `--ease-spring-soft` (đã có) | vượt khoảng 2% (viên chỉ báo) |
| | `--ease-out-soft` | `cubic-bezier(0.16, 1, 0.3, 1)` |
| | `--ease-in-out-soft` | `cubic-bezier(0.65, 0, 0.35, 1)` |
| | `--dur-press` / `--dur-fast` / `--dur-base` / `--dur-slow` | 120 / 160 / 320 / 560ms |
| | `--stagger-step`, `--enter-y`, `--enter-scale` | 40ms, 12px, 0.97 |
| | `--glass-press`, `--glass-lift` | 0.97, -2px |
| Kính (alias) | `--glass-bg-strong`, `--glass-shadow`, `--glass-highlight` | trỏ vào `--glass-bg-3`, `--glass-shadow-2`, `--glass-bevel` |
| Chữ | `--text-primary`, `--text-secondary` | `stone-100`, `--glass-text-2` (đổi theo theme) |
| Bo góc | `--glass-radius` 20→**24px**, thêm `--glass-radius-xl` 32px | thẻ 24, menu/hộp thoại 28, sheet 32 |

`--glass-ease` và `--glass-dur*` cũ giờ trỏ vào token mới, nên toàn bộ component đang dùng chúng đổi theo. `--glass-bg` và `--glass-border` **không** bị ghi đè, vì đây là màu người dùng tự chỉnh ở `/settings/theme`. Theme sáng Cổ Tự dùng chung token, vì chữ `stone-*` đã đổi theo theme.

## Thay đổi theo thành phần

| Thành phần | Thay đổi | File |
|---|---|---|
| Nút/thẻ kính `.lg-i` | Nhấn: thu 0.97 trong 120ms, nền kính sáng hơn. Thả: nảy về bằng lò xo. Hover (chỉ máy có chuột, `hover:hover` + `pointer:fine`): nâng 2px, bóng sâu hơn | `glass.css` |
| Trạng thái chọn | Kính có `aria-current` / `aria-pressed` / `aria-selected` / `data-active`: nền đặc hơn, viền sáng hơn, chuyển mềm | `glass.css` |
| Nút `_ui/Button` | Thêm `.ui-btn`: nâng/hạ bằng lò xo (trước đây `translate` không có transition nên đổi đột ngột), hover nâng 2px | `Button.js`, `glass.css` |
| Segmented / tab | `GlassThumb`: một viên kính trượt giữa các mục (FLIP bằng transform, kéo giãn nhẹ theo lò xo mềm). Áp cho 7 control: Segmented Huyền học, hệ cơ số Máy tính, tab Điện thoại, 2 nhóm Pomodoro, bộ lọc Dashboard, Loại phim | `glass/GlassThumb.js` + 6 file |
| Công tắc | Núm `.lg-knob`: vệt sáng, trượt bằng lò xo, nhấn thì núm giãn ngang | `WorkflowCard.js`, `WallpaperSettings.js` |
| Thanh nav kính | Cuộn xuống: đặc dần, thu 1.5% và nhích lên 2px (scroll-timeline, hoặc JS dự phòng). Lên đầu trang thì giãn lại | `glass.css` |
| Hộp thoại | Desktop: giãn ra từ nút đã mở (`--ui-origin`), đóng thì thu về đúng điểm đó. Nền tối + mờ 6px, chỉ animate opacity. Điện thoại (<640px): sheet trượt lên từ đáy, bo 32px, có tay nắm, kéo xuống >120px hoặc vuốt nhanh để đóng, thả sớm thì nảy về | `Modal.js`, `globals.css` |
| Toast | Vào bằng lò xo từ trên, thu ngược lên trên khi đóng (trước đây trượt ngang) | `globals.css` |
| Danh sách | `.lg-stagger`: 8 phần tử đầu so le 40ms, từ phần tử thứ 9 hiện ngay. Áp cho lưới công cụ trang cụm. Icon Sảnh cũng chỉ so le 8 cái đầu | `glass.css`, `ClusterPage.js`, `HomeScreen.js` |
| Xuất hiện | `icon-in` / `rise` / `fadeVariants`: trượt 12px + giãn từ 0.97 | `globals.css`, `motion.js` |
| framer-motion | `EASE` = ease-out-soft, `DUR` = 160/320/560ms | `_components/motion.js` |

**Cố ý giữ đặc:**
- Item danh sách dài (`lg-flat`).
- Chip trên ảnh/poster (`lg-chip`).
- Menu, tooltip, toast (`lg-solid`): chữ dài cần đọc rõ.
- Ô nhập (`lg-field`, lõm vào): chữ nhập không chìm.

Kính lồng kính vẫn chỉ có tint và hairline, không blur lần 2.

## Kiểm tra

Môi trường: Chromium 158 headless (CPU thuần, SwiftShader), `next start` bản production. Đối chứng là bản `main` (265ee36) build cùng máy, chạy cùng harness. Mỗi kịch bản chạy 3–5 lần, lấy trung vị. Điều tiết CPU 4x.

| Kịch bản | main | v5 | Khung >50ms |
|---|---|---|---|
| `/` 390px, cuộn | 58.2 fps | 58.5 fps | 0 / 0 |
| `/gia-vang` 390px, cuộn | 59.3 | 59.3 | 0 / 0 |
| `/tai-chinh` 390px, cuộn | 59.6 | 59.6 | 0 / 0 |
| `/` 1440px, đứng yên (nền trôi) | 59.7 | 60.0 | 0 / 0 |
| `/cinema` 1440px, đổi tab liên tục | 31.0 (27.9–40.8) | 32.6 (32.3–36.8) | 12 / 11 |

Ở kịch bản đổi tab, frame dài đến từ việc React render lại kết quả phim và các request lỗi 503 (sandbox không ra mạng ngoài), cả hai bản đều bị như nhau. Viên kính trượt không làm giảm fps.

**Đã xác nhận bằng harness:**
- Viên chỉ báo đi qua 19 vị trí khác nhau trong 35 khung, nghĩa là trượt liên tục chứ không nhảy.
- Viên chỉ báo dừng khớp mục mới (lệch dưới 1.5px). Mục đang chọn không còn nền riêng.
- Hộp thoại desktop: `ui-modal-in` 520ms, origin theo nút đã mở; đóng chạy `ui-modal-out` 220ms.
- Sheet 390px: rộng 390, sát đáy (khe 0px), tay nắm hiển thị, đóng chạy `ui-sheet-out`.
- Không tràn ngang trên `/`, `/gia-vang`, `/tai-chinh` ở cả 390 và 1440.
- Console không có lỗi JS. Lỗi duy nhất là 503 từ API dữ liệu vì sandbox không ra mạng.
- Số vùng `backdrop-filter` đang hiển thị: `/gia-vang` 1–2, `/tai-chinh` 1, `/` 6.

**Tương phản** (chữ so với pixel nền sáng/tối nhất ở phân vị 5/95, đã ẩn chữ khi chụp):

| Cặp | Tỷ lệ |
|---|---|
| Tab đang chọn trên viên kính (Pha Lê) | 7.34 |
| Mô tả thẻ (Pha Lê) | 10.47 |
| Liên kết thanh nav kính (Pha Lê) | 10.93 |
| Mô tả thẻ (Cổ Tự, sáng) | 6.98 |
| Liên kết thanh nav kính (Cổ Tự) | 10.93 |

Tất cả đều ≥ 4.5 (AA).

**Giảm chuyển động / trong suốt / không backdrop-filter:**
- `prefers-reduced-motion`: không stagger (hiện ngay), viên chỉ báo nhảy thẳng, nav không thu, hover không nâng. Nền trôi bị rút về 1ms.
- `prefers-reduced-transparency`: kính bỏ `backdrop-filter`, dùng nền đặc. Nền hộp thoại tối 72%, không blur.
- Không có backdrop-filter: dùng chung nhánh tầng T2 và `@supports not`. Ép T2 thì không còn bề mặt nào blur, chữ vẫn trên nền đặc.

Test tự động: `web/tests/liquid-motion.test.mjs` (token và khoảng thời lượng, đủ nhánh reduced-motion, không transition width/height/top/left, mỗi `lg-seg` có `GlassThumb`, Modal có điểm neo và sheet).

## Giới hạn và giả định

- **Hover thật** (`hover: hover`) không giả lập được trong headless shell, vì Chromium báo "Unsupported media feature". Rule đã có trong CSS build, nhưng nâng 2px khi rê chuột cần xem trên máy thật.
- **Diện tích kính** trên Sảnh ở 390px là khoảng 75% khung (gồm thẻ Lời sấm, thẻ chào lần đầu, Dock), bằng đúng bản `main`. Không đổi để giữ nguyên cấu trúc thông tin. Trang nội dung ở mức 5–32%.
- **Nền trôi** giữ chu kỳ 70–95 giây và `steps()` của spec v4, không rút xuống 20–40 giây. Rút ngắn thì mỗi giây số lần các tấm kính phải blur lại tăng gấp đôi (đã đo ở phase 1).
- **Chuyển trang:**
  - Tải trang đầy đủ dùng View Transitions có sẵn.
  - Điều hướng client giữ framer-motion hiện có.
  - Không thêm `template.js`, vì sẽ remount cả cây mỗi lần đổi route.
- **Light/dark** đi theo theme của app (`data-theme`), không theo `prefers-color-scheme`. App đã có bộ chọn theme riêng và token kính ánh xạ vào đó.
- Không thêm thư viện mới. Chỉ dùng CSS và framer-motion có sẵn.

## Tinh chỉnh nhanh

| Muốn | Sửa |
|---|---|
| Kính trong hơn / đặc hơn | Tỷ lệ `72% / 75% / 78%` trong `--glass-bg-1/2/3` (số nhỏ hơn thì trong hơn, nhưng phải đo lại AA), hoặc `--glass-blur-1/2/3` |
| Viền sáng hơn | `--glass-stroke-strong` |
| Bo góc lớn hơn | `--glass-radius` (thẻ), `--glass-radius-lg` (panel/hộp thoại), `--glass-radius-xl` (sheet) |
| Chuyển động nhanh / chậm hơn | `--dur-fast` / `--dur-base` / `--dur-slow` (framer: `DUR` trong `motion.js`) |
| Nảy nhiều / ít hơn | `--ease-spring` / `--ease-spring-soft` trong `globals.css` |
| Nhấn lún sâu hơn | `--glass-press` (giữ trong khoảng 0.96–0.98) |
| So le nhanh hơn | `--stagger-step` |
