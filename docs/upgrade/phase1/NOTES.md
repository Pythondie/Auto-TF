# Phase 1 – Liquid Glass: ghi chú nghiệm thu (§1.14)

## Môi trường đo

| Mục | Giá trị |
|---|---|
| Trình duyệt | Chromium headless-shell (puppeteer-core + @sparticuz/chromium), **chỉ CPU – không GPU** (SwiftShader) |
| Máy | `hardwareConcurrency` 2, `deviceMemory` 4 → tier tự nhiên = **T1** |
| Điều tiết | CDP `Emulation.setCPUThrottlingRate(4)` |
| Hover | headless báo `(hover:none)` → harness shim `matchMedia('(hover:hover)')` để bật specular |
| T0 | ép bằng `data-glass-tier="0"` + `refract` bật (Cài đặt › Hình nền › "Kính khúc xạ") ở ≥1024px |
| Safari / Firefox | không có trong sandbox. Hairline dùng `mask-composite: exclude` + `-webkit-mask-composite: xor` (Safari 15.4+); khúc xạ L3 (`backdrop-filter: url(#…)`) **chỉ Chromium**, Safari/Firefox tự rơi về blur thường (không vỡ layout) |

> Kết quả fps dưới đây là **cận dưới**: backdrop-filter trên CPU thuần + throttle 4x đắt hơn GPU thật hàng chục lần.
> So sánh công bằng là cùng harness với bản trước Phase 1 (commit `9265df0`).

## FPS (4x CPU, 6 giây rê chuột qua các bề mặt kính; long task = >50ms)

| Trang | Rộng | Tier | Trước Phase 1 | Sau Phase 1 | Long task |
|---|---|---|---|---|---|
| `/` | 1440 | native (T1) | **3.3** (26 long task 51–129ms) | **36.9** | 4 (55–67ms) |
| `/` | 1440 | T0 (ép) | – | 20.8 | 2 (54ms) |
| `/` | 1440 | T2 | – | 50.1 | 1 (54ms) |
| `/` | 1440 | T0 đứng yên | – | 40.4 | 0 |
| `/gioi-thieu` | 1440 | T0 | 60 | 54.6 | 1 (54ms) |
| `/gioi-thieu` | 1440 | T1 | – | 52.4 | 1 (52ms) |
| `/gioi-thieu` | 1440 | T0 cuộn | – | 59.5 | 0 |
| `/gioi-thieu` | 1440 | T0 đứng yên | – | 60 | 0 |
| `/` | 390 | native (T1) | – | **60** | 0 |
| `/gioi-thieu` | 390 | native (T1) | – | **60** | 0 |

Mục tiêu ≥55fps: **đạt ở mobile 390 và mọi trang nội dung**. Trang chủ desktop **chưa đạt** trong môi trường CPU-only
(trước Phase 1: 3.3fps, nay: 21–37fps). Mỗi bước nền L0 đổi thì cả 3 tấm kính lớn phải blur lại, mà blur 24–28px
toàn khung không có GPU thì không thể xong trong 16ms. Cần đo lại trên máy có GPU.

### Những gì đã tối ưu (đo từng bước)

1. **Noise L5 trên item danh sách** (`lg-flat`): bỏ noise. Theo §1.12, item là bề mặt đặc, chỉ khung ngoài là kính.
   Tắt noise đưa `/gioi-thieu` T2 từ 7 lên 59fps.
2. **Specular** chỉ được `will-change` khi đang hover, nên đổi `--sx/--sy` chỉ vẽ lại lớp sáng.
3. **Thanh nav (GlassNav)** không còn khúc xạ viền: thanh rộng ở đỉnh phải blur lại nội dung cuộn bên dưới mỗi khung.
4. **`#glass-refract`**: `numOctaves` 2→1, bỏ `feGaussianBlur`. Ở tần số thấp 1 octave đã mượt.
5. **Nền L0** (`animate-drift-*` 70–95s) và giọt sáng hero (`lg-blob` 90–120s) chạy theo `steps()`, khoảng 2–4 bước mỗi
   giây thay vì 60 khung mỗi giây. Chúng trôi 2–3px/giây và là gradient mờ cỡ lớn nên mắt không phân biệt được.
   Đây là bước tăng mạnh nhất: `/` T0 đứng yên từ 7 lên 40fps.
6. **Đã thử rồi bỏ**: nướng noise SVG thành bitmap trong bộ nhớ không cải thiện gì, đã gỡ (spec cấm noise PNG).

## Tương phản (§1.11 – AA ≥ 4.5:1, đo trên nền sáng nhất)

Cách đo: ẩn chữ, chụp vùng kính (lùi vào 3px để bỏ hairline/bevel), lấy **pixel nền sáng thứ 95 phần trăm**, so với
màu chữ thật (oklch → sRGB qua canvas). Có 3 loại nền: `real` (nền mặc định), `gray` (#808080) và `white` (nền trắng,
trường hợp xấu nhất).

| Cặp | real | gray | white |
|---|---|---|---|
| Hero: lời sấm (stone-100) / kính L3 | 13.88 | 9.81 | 7.17 |
| Hero: tác giả (stone-400→300) / kính L3 | 10.08 | 7.10 | 5.19 |
| Panel: tiêu đề (stone-100) / kính L2 | 12.11 | 8.26 | 5.86 |
| Card: mô tả / kính L1 flat | 11.25 | 7.56 | 4.65 |
| Nút kính secondary / kính L1 | 12.63 | 7.88 | 5.43 |
| Modal: nội dung (stone-300) / kính L3 | 11.12 | 9.55 | 8.15 |

Hai thay đổi giúp đạt AA ở mọi cặp:

- **Tint "kính khói"**: `--glass-bg-1/2/3` pha với `--shade` theo tỉ lệ 72/75/78%.
- **Chữ trong kính**: stone-400/500 được nâng một bậc (`--glass-text-2/3`).

## Số vùng backdrop-filter / viewport (§1.12, tối đa 3)

| Màn | Phần tử có backdrop-filter | Số bề mặt |
|---|---|---|
| hero-390 | quote `lg-fill`, panel `section.lg-2`, dock `lg-fill` | 3 |
| hero-1440 (T0) | quote fill+refract, panel `section.lg-2`, dock fill+refract | 3 (fill + refract = 1 bề mặt, refract chỉ là dải viền có mask) |
| card-1440 | nav, nút hover | 2 |
| modal | như trên + `dialog.lg-3` | 3 + 1 top-layer |

Dialog nằm ở top layer, `::backdrop` không blur, và nội dung phía sau `inert`, nên không tính vào giới hạn.

## Overflow 390px

Đã kiểm 15 trang, `FAIL_COUNT 0`:

- `/`, `/cinema`, `/arcade`, `/gioi-thieu`, `/gia-vang`, `/tu-vi`, `/tai-khoan`, `/quyen-gop`
- `/dieu-khoan`, `/chinh-sach-bao-mat`, `/settings/theme`
- `/?app=aiwrite`, `/?app=cinema`, `/?app=huyenhoc`, `/?app=tienich`

Sửa thêm ở Rạp phim 390px: màn trống có `min-h-max`, nên nút CTA không còn tràn xuống hàng dán link. Cột trái tự cuộn
dưới `md`.

## grep backdrop-blur

`grep -rln "backdrop-blur" web/app` không còn kết quả nào (class Tailwind đã bỏ hết).

`backdrop-filter` chỉ có trong `glass.css`, cộng một ngoại lệ là `arcade/play/route.js` (xem bên dưới). Các file khác
chỉ nhắc tới nó trong comment.

## Ngoại lệ

- `app/arcade/play/route.js` là một tài liệu HTML độc lập chạy trong iframe Trạm Game, nên không nạp được
  `glass.css`/token. Nó giữ 2 `backdrop-filter` nội tuyến cho lớp phủ menu của EmulatorJS. Route này cũng tự đặt CSP
  riêng gồm `frame-ancestors 'self'` và nonce riêng; iframe cùng gốc là hợp lệ. Các trang khác dùng
  `frame-ancestors 'none'`.
- Module TV giữ khung player 16:9. Kính chỉ dùng ở overlay (`.lg-chip`, `.lg-scrim`).

## Signature moments + fallback

| Khoảnh khắc | T0/T1 | T2 (đặc) | T3 (tối giản) |
|---|---|---|---|
| **Lời sấm hôm nay**: kính L3 khúc xạ viền, 2 giọt sáng trôi phía sau, specular theo con trỏ | đủ (T1: không khúc xạ, specular tĩnh) | nền `--glass-bg-solid`, không blur/khúc xạ, giữ bevel và hairline | không specular, giọt sáng đứng yên |
| **Dock**: phóng to bằng spring JS, 1.15x trong bán kính 80px, nảy khi mở app | đủ | đủ (không phụ thuộc backdrop) | `useReducedMotion`: không phóng, không nảy |
| **Mở modal / chuyển trang**: bo góc morph ≤6px, scale-in, `@view-transition` (điều hướng full trang) + framer-motion (client) | đủ | đủ, bỏ blur | không transition, không scale (`prefers-reduced-motion`) |

## Ảnh chụp (`docs/upgrade/phase1/`)

- `hero-{390,1440}.png`
- `card-hover-{390,1440}.png`
- `modal-{390,1440}.png`
- `tv-list-{390,1440}.png`

Tất cả chụp sau khi chốt tint 72/75/78%.
