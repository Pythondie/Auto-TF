# Phase 0 – Nền móng (ghi chú nghiệm thu)

- 0.1 Baseline: `docs/perf/baseline.md` (+ `baseline.json`, script `docs/perf/measure.mjs`), đo TRƯỚC mọi tối ưu.
- 0.2 AI Viết 390px: đã sạch từ `cca5bb2` (15 trang scrollWidth == clientWidth).
- 0.3 Gỡ Phim: xoá `app/phim`, `app/api/phim`, `lib/phim`, test, ảnh; gỡ khỏi sitemap / CommandPalette / next.config; xoá ENV preview `PHIM_*` trên Vercel.
  `git grep -iE "lib/phim|/phim|PHIM_|nguonc|phimapi|embed12"` → 0 dòng. Logo: imgur → avatar chữ, `onError` fallback.
- 0.4 TV: `lib/tv/channels.ts` (nguồn duy nhất), `lib/tv/health.ts` + `POST /api/tv/health` (HEAD, UA trình duyệt + Referer, 4s, 4 song song,
  chỉ 404/410 = chết, cache 6h server / 3h client, chống SSRF). Mục "Nguồn lỗi" thu gọn. Player: timeout 8s, lỗi tiếng Việt, "Thử kênh khác",
  hls.js `lowLatencyMode:false`, destroy khi unmount, chọn chất lượng.
- 0.5 Header: XFO SAMEORIGIN; CSP thi hành giữ nguyên (nonce + strict-dynamic); thêm CSP Report-Only "đích" với host chính xác cho frame/connect/media.
- 0.6 API: giới hạn IP+route (30/phút đọc, 5/phút nặng, 429 + Retry-After), 413 > 32 KB, zod/mini + `{error, code}`,
  chữ ký HMAC client (chỉ ghi nhận, `API_SIG_ENFORCE=1` để chặn), honeypot + ≥2s cho form công khai, robots không liệt kê /api (thay bằng X-Robots-Tag), `npm audit` 0 lỗ hổng.
- 0.7 Config: `compress`, `optimizePackageImports`, AVIF/WebP (đã có), static immutable (Next mặc định).

Ảnh: `tv-390.png`, `tv-1440.png` (playlist giả lập: 1 kênh ok, 1 kênh 403 = "warn" vẫn hiện, 2 kênh 404 vào "Nguồn lỗi").
