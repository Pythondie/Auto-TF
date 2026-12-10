# Phase 5: đo và nghiệm thu tổng (spec v5)

Môi trường đo được ghi ở từng dòng. "Local" là `next start` trên sandbox; vì sandbox không ra được Internet, nguồn dữ liệu được phát lại từ **mẫu thật** (`docs/data/samples`, lấy từ máy chủ nước ngoài) qua preload đếm `fetch`. "Runner" là GitHub Actions chạy Lighthouse CLI mobile (run 48368036817, Lượt 3). Số đo local chỉ dùng để so trước/sau trong cùng môi trường.

| # | Chỉ số | Trước | Sau | Mục tiêu | Đạt |
|---|---|---|---|---|---|
| 1 | Request tới nguồn / 100 lượt xem `/gia-vang` | 212 (cache lạnh, baseline v5) | 4 khi cache lạnh, tức 1 lần/nguồn (Lượt 1); **0** khi cache ấm (đo lại 10/12, 100 request song song) | ≤ 2/nguồn | ĐẠT |
| 2 | TTFB `/gia-vang` (local) | 29 ms (baseline v5, Lighthouse) · SSR lạnh 257 ms | 34 ms (Lighthouse Lượt 3) · 100 request tuần tự cache ấm: p50 14 ms, p95 24 ms | – | – |
| 3 | LCP mobile 4G: `/gia-vang` · `/ty-gia/usd` · `/gia-vang/vang-mieng-sjc` (runner) | 3133 ms (local baseline) | 2363 · 3154 · 3061 ms | < 2000 ms | **CHƯA ĐẠT** (khoảng 2,6 s là render delay do JS layout dùng chung; xem `docs/perf/phase3.json`) |
| 4 | CLS | 0.016 | `/gia-vang` 0.016 · 3 trang programmatic **0** | 0 | Trang programmatic đạt; `/gia-vang` còn 0.016 |
| 5 | First-load JS `/gia-vang` (gzip) | 193.9 KB | 194.6 KB (+0.7) · trang programmatic 173.2 KB | ≤ baseline + 20 KB | ĐẠT |
| 6 | Số URL trong sitemap index | – | index có 5 file con, tổng 132 URL (static 10 gồm `/nhan-tin`, tools 2, gia-vang 8, ty-gia 98, lai-suat 14) | mỗi file ≤ 5000 | ĐẠT |
| 7 | Trang indexable / tổng sinh ra | – | 120 / 120 trang programmatic (gia-vang 8, ty-gia 98, lai-suat 14); tổ hợp không có dữ liệu thật không được sinh mà trả 404 (vd. `/lai-suat/vcb`, `/ty-gia/usd/ngan-hang-gia`) | – | ĐẠT |
| 8 | seo-audit: maxSimilarity · min words | – | 59.8% · 1034 chữ (≥ 18 số/trang), 0 cặp ≥ 60%, chạy lại 10/12 | < 80% | ĐẠT |
| 9 | Nguồn chết thì trang hiện last-good, không trắng | – | Có: 200 + banner "giá lúc …" từ last-good (DB ở Lượt 2, file đã commit ở Lượt 3); 120 trang dùng 9 lần gọi nguồn; ảnh `docs/v5/phase3/*-stale.png` | có | ĐẠT |
| 10 | Số dòng DB sau 3 lần cron snapshot | 9427 | **9494** sau lần 1, 2 và 3 (không tăng sau lần 2; run 48349059930) | không tăng | ĐẠT |
| 11 | Push: gửi thành công · skip trùng | – | Nghiệm thu E2E: cron lần 1 gửi **2/2** người active (1 Telegram + 1 email), bỏ qua 1 người pending, 1 người chặn bot → `unsubscribed`; cron lần 2 log "skip: already sent (2/2 …)", **0 tin trùng** | có | ĐẠT |

## Ghi chú

- Dòng 11 chạy trên `next start` thật, với bản giả lập Turso (Hrana HTTP trên `node:sqlite`) và Telegram/Resend giả lập. Chi tiết 15/15 kiểm tra ở `docs/v5/phase4/acceptance.json`. Lý do không gửi tin thật: chưa có danh sách người đăng ký thật và cần tránh nhắn nhầm. Production chỉ chạy kịch bản này sau khi merge (workflow `push.yml`, 00:30 UTC).
- Dòng 3 không đạt từ Lượt 3 và lượt này không đổi. Nguyên nhân là JS layout dùng chung (`app/layout`) gây render delay; muốn sửa phải đổi layout, mà spec cấm đổi layout/theme trong v5. Đề xuất: tách hiệu ứng nền và desktop shell khỏi route dữ liệu ở một lượt riêng, khi được duyệt.
