# Baseline hiệu năng (Phase 0.1)

Đo lúc: 2026-12-09T06:20:00.116Z · commit `6a6c9e5` (trước mọi thay đổi của bản nâng cấp v4).

Môi trường: local `next start` (production build, sandbox), Lighthouse 12.8.2 mobile preset, simulated throttling (4x CPU, Slow 4G), headless Chromium; INP is not measurable in lab -> TBT reported as the INP proxy.

Mỗi route chạy 3 lần, lấy trung vị. TTFB đo trên máy cục bộ nên **không** đại diện Vercel (chỉ dùng để so trước/sau trong cùng môi trường).

| Route | Perf | A11y | BP | SEO | LCP (ms) | FCP (ms) | CLS | TBT ≈ INP (ms) | TTFB (ms) | JS (KB gzip) | CSS (KB gzip) | Requests | Ảnh |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `/` | 75 | 100 | 100 | 100 | 2899 | 1536 | 0 | 803 | 26 | 206.1 | 36.7 | 38 | 1 |
| `/cinema` | 86 | 100 | 96 | 100 | 3012 | 1527 | 0.018 | 352 | 21 | 188.5 | 36.7 | 29 | 1 |
| `/arcade` | 94 | 96 | 100 | 100 | 2982 | 1532 | 0 | 122 | 19 | 184.4 | 36.7 | 25 | 1 |
| `/gioi-thieu` | 92 | 100 | 100 | 100 | 2988 | 1687 | 0.016 | 124 | 26 | 176 | 36.7 | 24 | 1 |
| `/gia-vang` | 94 | 100 | 100 | 100 | 2679 | 1511 | 0.015 | 184 | 52 | 176 | 36.7 | 24 | 1 |

JS/CSS = tổng `transferSize` (đã nén gzip bởi `next start`) của mọi Script/Stylesheet tải trong lần đầu (first load, profile trắng). Số liệu thô từng lần chạy: `docs/perf/baseline.json`.

Tái lập: build production → `next start -p 3100` → `node perf.mjs http://127.0.0.1:3100 out.json 3 / /cinema /arcade /gioi-thieu /gia-vang` (Lighthouse 12 node API + Chromium headless).
