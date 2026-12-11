# v5 Phase 1: số đo trước/sau

Cách đo:
- Máy local (sandbox, không có internet), `next build --webpack` + `next start` trên cổng 3100.
- Các nguồn dữ liệu được giả lập bằng **phản hồi thật đã ghi lại** trong `docs/data/samples/` (lấy từ GitHub runner, 2026-12-09 14:11Z), độ trễ giả lập 120ms.
- Số request tới nguồn được đếm bằng bộ đếm module-level trong `web/lib/data/fetcher.ts` (`DATA_COUNTER_FILE`) và preload đếm `fetch`.
- Công cụ: `web/scripts/loadtest-data.ts`.
- Baseline trước Phase 1: `docs/perf/baseline-v5.json`.

## 1. Request tới nguồn (tiêu chí 1: ≤ 2)

| kịch bản (cache trống) | trước (baseline v5) | sau Phase 1 |
|---|---|---|
| 1 lần tải `/gia-vang` | 8 | 4 (pnj 1, gold-api 1, vcb 1, er-api 1) |
| 100 request đồng thời `/gia-vang` | **212** | **4**, tức mỗi nguồn 1 (≤ 2 → PASS) |
| 100 request đồng thời `/ty-gia` | 204 | 4, mỗi nguồn 1 (PASS) |
| 100 `/gia-vang` + 100 `/api/market` + 100 `/api/data/gold` cùng lúc | 164 | 4 |
| 100 `/gia-vang` khi cache đã ấm | n/a | 0 |

`adapterRounds` (số lượt adapter chạy) ở mọi kịch bản lạnh: gold 1, fx 1.

Trước khi thêm thời gian giữ 3s cho single-flight, 100 request lạnh `/gia-vang` gây 2 lượt (8 request): các request cuối của đợt tới trước khi Data Cache ghi xong. Sau khi thêm, chỉ còn 1 lượt.

Độ trễ của đợt 100 request lạnh trên 1 tiến trình local:

| route | trước | sau |
|---|---|---|
| `/gia-vang` | p50 1866ms, p95 2450ms | p50 1810ms, p95 2387ms |
| `/ty-gia` | n/a | p50 1775ms, p95 2313ms |

Thời gian ở đây chủ yếu là CPU để render SSR 100 trang cùng lúc trên sandbox, không phải thời gian gọi nguồn. Khi cache đã ấm, `/gia-vang` có p50 1637ms nhưng 0 request tới nguồn.

## 2. Header (curl, cache ấm)

| route | Cache-Control | X-Data-Source |
|---|---|---|
| `/api/data/gold` | `public, s-maxage=600, stale-while-revalidate=2400` | live / cache |
| `/api/data/fx` | `public, s-maxage=900, stale-while-revalidate=3600` | live / cache |
| `/api/data/interest` | `public, s-maxage=21600, stale-while-revalidate=86400` | live / cache |
| `/api/data/*` khi nguồn chết | `public, s-maxage=60` | last-good |
| `/api/market` (giữ shape cũ + `stale`, `staleAt`, `goldAt`, `sources`) | `public, max-age=60, s-maxage=600, stale-while-revalidate=2400` | n/a |
| `/api/health`, `/api/me` | `no-store, max-age=0` (không đổi) | n/a |

Số mục khi nguồn khỏe: gold 8, fx 23, interest 36.

## 3. Tiêu chí 2: ENV URL sai hoặc không có mạng

Đặt `DATA_GOLD_*`, `DATA_FX_*`, `DATA_INTEREST_*` thành `https://invalid.example`:
- `/api/data/{gold,fx,interest}` trả **200** với `x-data-source: last-good` và `stale: true`, `fetchedAt` = 2026-12-09T14:11:54Z. Không có 500 và không lộ stack trace.
- HTML SSR của `/gia-vang` và `/ty-gia` có dòng «Dữ liệu lúc 21:11 09/12 (nguồn đang cập nhật lại)» và «Nguồn: PNJ, gold-api.com · cập nhật 21:11 09/12/2026».
- Log có `[data] gold:pnj lỗi – fetch failed; thử SJC` và `gold: dùng last-good lúc …`.
- Trường hợp không có last-good: kiểm end-to-end bằng một bản build riêng có file last-good rỗng, chạy với mọi nguồn chết.
  - `/api/data/{gold,fx,interest}` trả 503 `source_unavailable` kèm `Retry-After: 120` và `Cache-Control: no-store`.
  - `/api/market` trả 503 `market_unavailable`.
  - Không có 500 và không lộ stack trace.
  - `/gia-vang` và `/ty-gia` vẫn trả 200, hiện «Nguồn đang bảo trì, vui lòng thử lại sau» cùng nút «Thử lại» và «Về trang chủ», không có bảng.
  - Log: `[data] gold: KHÔNG có last-good – circuit gold đang mở`.
- Lưu ý: last-good đi kèm repo có hạn dùng theo bảng TTL (gold 48h, fx 7 ngày, interest 30 ngày, tính từ 09/12 14:11Z). Quá hạn đó, một instance vừa khởi động mà gặp nguồn chết sẽ hiện «bảo trì» đúng theo spec. Mỗi lần lấy nguồn thành công, bản mới nhất được ghi vào bộ nhớ; Phase 2 sẽ lưu vào DB để không còn phụ thuộc vào file đi kèm repo.

## 4. Tiêu chí 3: lỗi 403 mở circuit

Mọi nguồn được giả lập trả 403 (`MOCK=403`):
- Request 1–3: mỗi nguồn bị gọi 3 lần (tổng 9 request; 403 không được retry).
- Request 4–6: **0** request tới nguồn, vẫn trả 200 với last-good.
- Log:
  ```
  [data] circuit gold:pnj: open (3 lỗi liên tiếp, lỗi cuối: HTTP 403) – nghỉ 10 phút
  [data] circuit gold:xau: open (...)
  [data] circuit gold:sjc: open (...)
  [data] circuit gold: open (...)
  gold: dùng last-good … – circuit gold đang mở
  ```

## 5. Lighthouse mobile (local; chỉ dùng để so sánh trước/sau)

Đo công bằng: build `a5ce551` (trước Phase 1) và `81e2273` (sau) chạy song song trên cùng máy, xen kẽ 2 vòng × 3 lần cho mỗi route (n = 6), lấy median:

| route | Perf | LCP (median · khoảng) | TBT (median · khoảng) | CLS | JS gzip |
|---|---|---|---|---|---|
| `/gia-vang` trước | 90 | 3078 · 2589–3756 | 243 · 179–372 | 0.016 | 193.9KB |
| `/gia-vang` sau | 85 | 3131 · 2571–3650 | 292 · 128–442 | 0.016 | 194.6KB |
| `/ty-gia` trước | 92 | 2652 · 2566–3374 | 247 · 172–394 | 0.016 | 193.9KB |
| `/ty-gia` sau | 89 | 3094 · 2583–3264 | 308 · 205–444 | 0.016 | 194.6KB |

Khoảng giá trị trước và sau chồng lên nhau gần hết. LCP chia thành 2 cụm (khoảng 2.6s và khoảng 3.1s) ở cả hai build, đây là nhiễu của throttling giả lập trên sandbox dùng CPU chung, không phải khác biệt thật. Phase 1 chỉ thêm code phía server và component `DataStatus` (+0.7KB JS), không thêm script hay ảnh. Không thấy suy giảm có ý nghĩa. Phase 3 sẽ đo LCP < 2.0s trên preview.

## 6. Kiểm tra

- `tsc --noEmit`: 0 lỗi.
- `eslint . --max-warnings=0`: 0.
- `npm test`: 312/312, trong đó `tests/data-layer.test.mjs` có 16 test.
- `npm run build`: rc=0.
- `scripts/leak-scan.sh`: OK.

## 7. Ảnh chụp (`docs/v5/phase1/`)

| file | trạng thái |
|---|---|
| `gia-vang-390-full.png`, `gia-vang-1440.png` | nguồn khỏe |
| `ty-gia-390-full.png`, `ty-gia-1440.png` | nguồn khỏe |
| `gia-vang-390-stale.png`, `gia-vang-390-full-stale.png`, `gia-vang-1440-stale.png`, `ty-gia-1440-stale.png` | nguồn chết → last-good + banner giờ cũ |
| `tienich-window-1440-maintenance.png` | không có dữ liệu → «Nguồn đang bảo trì» (cửa sổ Tiện ích, `/api/market` bị chặn thành 503) |
| `gia-vang-390-maintenance-page.png`, `gia-vang-1440-maintenance-page.png`, `ty-gia-390-maintenance-page.png` | trang độc lập, bản build **không có last-good** và mọi nguồn chết → «Nguồn đang bảo trì» + «Thử lại» + «Về trang chủ» |

Trên các ảnh: không có lỗi trang hay lỗi hydration, không có NaN/undefined/0 giả, không bị tràn ngang.

## 8. CI và các mục tồn đọng đã xử lý

- CI (`.github/workflows/ci.yml`, bước HTTP checks) đã đỏ từ `6a6c9e5` (Task 80, trước v5). Nguyên nhân là 2 kiểm tra cũ chưa cập nhật theo Task 80: `/pricing` nay chuyển hướng 308 sang `/quyen-gop`, và mã lỗi Cloud Android nay là `phone_locked`. Đã sửa `web/scripts/http-check.sh` theo hành vi hiện tại.
- Đã thêm vào `http-check.sh`:
  - `/gia-vang`, `/ty-gia`, `/quyen-gop` trả 200 kèm CSP;
  - `/api/data/{gold,fx,interest}` trả 200, header `public, s-maxage=…`, có `X-Data-Source`, dữ liệu không rỗng / NaN;
  - `/api/market` có gold + fx;
  - trang dữ liệu có dòng «Nguồn: …».
- CI chạy trên máy chủ nước ngoài có mạng thật, nên mỗi lần push đều kiểm nguồn live (annotation `data <resource>`).
- Chạy `http-check.sh` ở local: 46 đạt, 0 lỗi.
- «18 ngoại tệ» (`/gioi-thieu`, registry): đã xác minh. `/api/market` trả đúng 18 mã (USD EUR JPY CNY KRW GBP AUD SGD THB TWD HKD CAD CHF MYR LAK KHR RUB INR) khi open.er-api hoạt động. Nếu chỉ còn VCB thì còn 15 mã, vì VCB không có LAK, KHR, TWD.
