# v5 Phase 2 – DB lịch sử: số đo nghiệm thu

Hướng dẫn vận hành nằm ở `docs/data/cron.md`; ước tính lưu trữ ở `docs/data/storage.md`.

## 1. Nghiệm thu 2.7, chạy local

**Môi trường:**
- `next start` bản build production thật.
- Turso giả lập bằng HTTP Hrana v2 trên `node:sqlite` (client là `@libsql/client` thật, gồm `store_sql` và batch có điều kiện).
- Nguồn phát lại mẫu thật trong `docs/data/samples`.
- Sandbox không ra được Internet. Bản chạy với Turso thật và nguồn thật nằm ở mục 2.

Lệnh: `scripts/snapshot-acceptance.ts http://127.0.0.1:3100 <token>`

| Kiểm tra | Kết quả | Chi tiết |
|---|---|---|
| Token sai → 401, không ghi | PASS | HTTP 401, số dòng 54 → 54 |
| Lần 1: `ok=true items=67` (gold 8, fx 23, interest 36) | PASS | 54 → **121** dòng |
| Lần 2 / lần 3 | PASS | **121 → 121**, count không tăng sau lần 2 |
| History 30d gold/pnj-sjc | PASS | API 2 ngày = DB 2 ngày (08/12 backfill, 09/12 cron) |
| History 30d fx/USD | PASS | API 2 ngày = DB 2 ngày |
| History 30d interest/vietinbank-12m | PASS | API 1 ngày = DB 1 ngày (lãi suất không có nguồn lịch sử) |
| History 90d fx/USD | PASS | `[2026-11-09 25320, 2026-12-08 25850, 2026-12-09 25760]`. Chỉ ngày thật; các ngày trống ở giữa **không** được nội suy |
| `range=12d`, `resource=x` | PASS | 400, `no-store` |
| Thiếu header client | PASS | 403 |
| Header history | PASS | `public, s-maxage=3600, stale-while-revalidate=14400`, `X-Data-Since` |

**Backfill local** (31 ngày, nguồn lịch sử trả mẫu thật cho ngày có mẫu, ngày khác trả rỗng):
- gold gọi 31, có 2, ghi 14 dòng; fx gọi 31, có 2, ghi 40 dòng; 29 ngày "thiếu" được liệt kê, không bịa.
- Nhịp 1 request/giây/nguồn: 31 ngày mất 30 giây.
- Chạy lại thì bỏ qua ngày đã đủ và ghi 0 dòng (unit test).

## 2. Nghiệm thu với Turso thật và nguồn thật (GitHub Actions)

**Backfill:** run 48346832711, job `backfill`, `--days 365`, 1 request/giây/nguồn, khoảng 9 phút.

**Nghiệm thu:** run 48349059930, job `acceptance`: `next start` trên runner, Turso thật, nguồn thật, đọc qua annotation check-run.

| Kiểm tra | Kết quả | Chi tiết |
|---|---|---|
| Token sai → 401, không ghi | PASS | HTTP 401, dòng **9.427 → 9.427** |
| Cron lần 1 / 2 / 3 | PASS | `ok=true items=67` [gold ok/8, fx ok/23, interest ok/36]; ms 1920 / 288 / 187 |
| **count(*) sau 3 lần** | PASS | trước 9.427 → **9.494 → 9.494 → 9.494** (tăng 67 ở lần 1, không tăng sau lần 2) |
| History 30d fx/USD | PASS | API **30 ngày** = DB 30 ngày (2026-11-10 → 2026-12-09) |
| History 30d gold/pnj-sjc | PASS | API **26 ngày** = DB 26 ngày. PNJ không cập nhật Chủ nhật → ngày đó bỏ trống, không fill |
| History 30d interest/vietinbank-12m | PASS | API 1 ngày = DB 1 ngày (bắt đầu tích luỹ 09/12/2026) |

Thống kê DB sau nghiệm thu:

| resource | Dòng | Ngày | Khoảng |
|---|---|---|---|
| gold | 2.135 | 306 | 2025-12-09 → 2026-12-09 |
| fx | 7.323 (= 365 × 20 VCB + 23 hôm nay) | 366 | 2025-12-09 → 2026-12-09 |
| interest | 36 | 1 | 2026-12-09 |

**Phase 5, chỉ số 10:** "Cron snapshot: số dòng DB sau 3 lần chạy = **9.494** (không tăng sau lần 2)".

## 3. Nguồn chết / DB chết (module không crash)

| Tình huống | `/api/data/*` | Trang `/gia-vang`, `/ty-gia` | `/api/cron/snapshot` | `/api/data/history` |
|---|---|---|---|---|
| Nguồn sống, DB sống | 200 live/cache | số mới, nguồn + giờ | 200, ghi 67 | 200 |
| **Nguồn chết, DB sống** | 200 `last-good` lấy **bản DB 23:09**, mới hơn file commit 21:11 | banner "Dữ liệu lúc 23:09 09/12" | 200 `stale-skip`, **ghi 0** (không biến bản cũ thành điểm mới) | 200 |
| **Nguồn chết, DB chết** | 200 `last-good` lấy file commit 21:11; log `không đọc được last-good từ DB` tối đa 1 lần/10 phút | 200, banner 21:11 | 200 `stale-skip` | 503 "Chưa có dữ liệu lịch sử…" (không 500) |
| Chưa cấu hình Turso | như dòng trên | như dòng trên | 503 `db_unconfigured` | 503 |

Khi DB treo, last-good chỉ chờ 300 ms nếu đã có bản dự phòng khác, và chờ tối đa 2 giây nếu chưa có. Cả hai trường hợp đều có unit test.

## 4. Ảnh (390 + 1440, bản build thật)

| Ảnh | Trạng thái |
|---|---|
| `gia-vang-390-full.png`, `gia-vang-1440.png`, `ty-gia-390-full.png`, `ty-gia-1440.png` | nguồn sống, cron đã ghi DB |
| `gia-vang-390-full-stale.png`, `gia-vang-390-stale.png`, `gia-vang-1440-stale.png`, `ty-gia-1440-stale.png` | nguồn chết → last-good từ DB (23:09) |

Kiểm tra trên cả 8 ảnh:
- `scrollWidth == clientWidth` (390 / 1440);
- không có NaN;
- không lỗi hydration;
- dòng "Nguồn: PNJ, gold-api.com · cập nhật …" giữ đúng nguồn khi đọc từ DB.

Bố cục không đổi: Phase 2 không sửa component client nào.

## 5. Kiểm tra mã

- `next build`: PASS (`ƒ /api/cron/snapshot`, `ƒ /api/data/history`).
- tsc: 0 lỗi. ESLint: 0 cảnh báo.
- `npm test`: **323/323** (thêm 11 test trong `tests/snapshot.test.mjs`).
- `http-check`: 49/49 (thêm 3 kiểm tra snapshot / history).
- leak-scan: OK.
- Dependency mới: **0**. Dùng `@libsql/client` có sẵn, `zod/mini` có sẵn, `node:sqlite` chỉ trong test.

## 6. Đã tự quyết

- **Lịch snapshot mỗi 3 giờ (`17 */3 * * *`), không phải mỗi 30 phút như spec 2.4**, vì chủ repo quyết định giữ repo private. Quota Free là 2.000 phút/tháng; `*/30` tốn khoảng 1.440 phút và sẽ chặn CI/deploy. Mỗi 3 giờ tốn khoảng 240 phút.
- Lịch sử không mất gì: mỗi mục giữ 1 dòng/ngày (2.3). Lần chạy cuối trong ngày VN (22:17) chốt giá trị ngày đó.
- Nếu sau này repo chuyển public, đổi lại `*/30` bằng 1 dòng trong `snapshot.yml`.
