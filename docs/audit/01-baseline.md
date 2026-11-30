# Bước 1 — Audit baseline (main @ 4bbf694, trước khi nâng cấp)

Đo trên bản build production (`next build --webpack` + `next start`) trong sandbox CI.
Lighthouse 12 · preset **mobile** mặc định (Moto G Power, CPU chậm 4×, Slow 4G mô phỏng) · **median 3 lần**.
Số tuyệt đối trong sandbox có thể khác máy thật / Vercel Edge, nhưng mọi lần đo trước/sau dùng **cùng** máy + cấu hình → chênh lệch tin cậy được.

## Lighthouse mobile — `/`

| Chỉ số | Baseline | Mục tiêu |
|---|---|---|
| Performance | **81** (77 / 81 / 81) | ≥ 95 |
| LCP | **4.25 s** | < 2.0 s |
| TBT (đại diện INP trong lab) | **266 ms** | < 150 ms (INP) |
| CLS | 0.014 | < 0.05 |
| FCP | 1.07 s | — |
| Speed Index | 1.76 s | — |
| Accessibility / Best Practices / SEO | 100 / 100 / 100 | giữ |
| JS tải khi mở trang (transfer) | 218.6 KB | −30 % |
| JS không dùng tới | 80.1 KB | — |

**Nguyên nhân LCP chậm:** đồng hồ (phần tử lớn nhất) ẩn `opacity-0` tới khi hydrate xong; khối “Lời sấm” chỉ hiện sau khi JS tải xong + `fetch /api/daily-quote` + fade-in 1.1 s. → LCP phụ thuộc toàn bộ JS + 1 request API.

## Bundle JS đầu tiên — `/` (script trong HTML, gzip -9)

| | raw | gzip |
|---|---|---|
| Tổng 12 file | 788 KB | **253.2 KB** |
| (không tính `polyfills` — `noModule`, trình duyệt hiện đại không tải) | 748 KB | **214.6 KB** |
| CSS | 161 KB | 23.2 KB |

| Chunk | gzip | Nội dung |
|---|---|---|
| 3794 | 65.5 KB | Next.js App Router runtime (cố định) |
| 4bd1b696 | 62.4 KB | react-dom (cố định) |
| 6559 | **46.5 KB** | **framer-motion** (Dock, AppWindow, HomeScreen, DailyQuote, CommandPalette…) |
| polyfills | 38.6 KB | noModule |
| page | 15.7 KB | Desktop + Dock + Palette + registry + vault + pwa… |

Các route khác: `/pricing` 245 KB · `/arcade` 193 KB · `/settings/theme` 189 KB · `/cinema` 257 KB (gzip, gồm polyfills).

## Package nặng nhất

| Package | Kích thước | Ở đâu | Ghi chú |
|---|---|---|---|
| hls.js | 174 KB gzip (chunk chung với framer) | lazy — chỉ khi phát m3u8 | cần thiết cho HLS, đã tách |
| framer-motion | 46.5 KB gzip trong bundle đầu | **mọi trang** | thay bằng CSS transition / Web Animations (yêu cầu mới: 150–300 ms, cubic-bezier) ở shell |
| lucide-react | tree-shake (~0.3 KB/icon) | mọi trang | giữ (đã tree-shakeable) |
| @fontsource-variable/* | CSS 161 KB raw (đủ subset cyrillic/greek…) | CSS chặn render | self-host chỉ latin + latin-ext + vietnamese, preload |
| linkedom, @mozilla/readability, @libsql/client, undici | — | **chỉ server** | không ảnh hưởng client |

## Contrast fail (axe-core 4.x, WCAG 2 AA) — mọi route + từng cửa sổ ứng dụng

| Vị trí | Phần tử | Tỉ lệ |
|---|---|---|
| Short Feed | `text-stone-500` trên nền đen | 4.38 : 1 |
| /cinema | `text-stone-500` (11px) · `text-stone-600` (11px) | 4.38 · **2.74** : 1 |
| /pricing, /arcade, /settings/theme | `text-stone-500` (11px) | 4.38 : 1 |

Desktop, Automation Control, Máy tính, Trình duyệt, Rạp phim, Kho dữ liệu, Hệ thống: 0 lỗi axe.
Gốc rễ: màu chữ phụ `stone-500/600` hard-code → sửa ở tầng token (mọi theme đảm bảo chữ phụ ≥ 4.5 : 1).

## Kế hoạch đo lại
Script đo: Lighthouse (`lh.mjs`, median 3), bundle (`bundle.mjs`), axe (`axe.mjs`) — chạy lại sau mỗi bước; nếu Performance / A11y / BP / SEO tụt > 10 điểm so với baseline → revert bước đó.
