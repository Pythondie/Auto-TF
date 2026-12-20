# Cron snapshot – kho lịch sử giá (spec v5 Phase 2.4)

`.github/workflows/snapshot.yml` gọi `GET /api/cron/snapshot` **mỗi giờ** (phút 17: 00:17, 01:17 … 23:17 giờ VN). Mỗi lần gọi upsert 1 dòng cho mỗi mục mỗi ngày vào bảng `data_snapshot` (Turso). Hiện có 67 mục: vàng 8, ngoại tệ 23, lãi suất 36.

| | |
|---|---|
| Route | `GET`/`POST /api/cron/snapshot[?resource=all\|gold\|fx\|interest]` – `web/app/api/cron/snapshot/route.ts` |
| Xác thực | `Authorization: Bearer <token>`, so sánh hằng thời gian (`web/lib/cron.js`). Sai hoặc thiếu → **401**, không đọc nguồn, không ghi DB |
| Dữ liệu | Dùng lại Data Cache Phase 1 (`getData`) nên không gọi thêm nguồn ngoài TTL. **Chỉ ghi dữ liệu mới.** Nguồn chết (đang dùng last-good) → `stale-skip`, không ghi bản cũ thành điểm mới |
| Idempotent | `ON CONFLICT (resource, item_key, captured_day) DO UPDATE`. `captured_at` là giờ lấy từ nguồn, nên chạy lại không thêm dòng; trong ngày luôn giữ bản cuối |
| Phản hồi | `{ ok, resource, items, ms, results: [{ resource, status: ok\|stale-skip\|no-data, items, written, source, fetchedAt }] }`. DB lỗi hoặc chưa cấu hình → 503 (không 500) |

## 1. Đặt secret

1. **Token cron** (một trong hai cách):
   - Đặt `CRON_SECRET` (chuỗi ngẫu nhiên ≥ 32 ký tự, ví dụ `openssl rand -hex 32`) ở **cả hai** nơi:
     - GitHub: *Settings → Secrets and variables → Actions → New repository secret* `CRON_SECRET`;
     - Vercel: *Project → Settings → Environment Variables* `CRON_SECRET` (Production), sau đó redeploy.
   - Hoặc không đặt `CRON_SECRET`: token tự suy ra là `sha256("atf-cron:" + GH_PAT)` (cả workflow và website tính cùng công thức, `GH_PAT` đã có ở hai nơi).
2. **DB:** `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`.
   - Đã có trên Vercel (deploy.yml đẩy lên) và trong GitHub Secrets.
   - Job `backfill` và `acceptance` dùng chúng để ghi hoặc đếm trực tiếp.
3. **Tuỳ chọn:** biến repo `SITE_URL` (*Variables*), mặc định `https://diejj.vercel.app`.

> Lịch `schedule` của GitHub **chỉ chạy trên nhánh mặc định** (`main`), nên cron chỉ tự chạy sau khi merge.
>
> Trong khoảng giữa merge và lúc deploy xong, route trả 404 → job ghi *notice "Snapshot bỏ qua"* và kết thúc xanh.
>
> Repo đã **public** nên phút Actions miễn phí: lịch tăng từ 3 giờ/lần lên **mỗi giờ**. Bước làm nóng Monid (cùng job) vẫn chỉ chạy 3 giờ/lần (giờ UTC chia hết cho 3) để không tốn thêm lượt Monid trả phí.
>
> Mỗi mục vẫn chỉ giữ 1 dòng/ngày (lần chạy cuối trong ngày VN, 23:17, đè lên các lần trước), nên giá trong lịch sử sát giá đóng cửa hơn. Các lần chạy giữa ngày giúp bản last-good trong DB luôn mới (tối đa 1 giờ) khi nguồn chết; khi nguồn sống, trang vẫn lấy số mới qua cache 10–15 phút (Phase 1).

## 2. Chạy tay

```bash
# Gọi production ngay (cách nhanh nhất)
gh workflow run snapshot.yml -f task=snapshot -f resource=all

# Hoặc curl trực tiếp
curl -H "Authorization: Bearer $CRON_SECRET" "https://diejj.vercel.app/api/cron/snapshot?resource=gold"

# Backfill lịch sử thật (Vietcombank / PNJ), 1 request/giây/nguồn, không đè ngày đã có. Chạy lại an toàn.
gh workflow run snapshot.yml -f task=backfill -f days=365 -f resource=all

# Nghiệm thu 2.7: build + next start trên runner với Turso thật và nguồn thật
gh workflow run snapshot.yml -f task=acceptance
```

Chạy local (cần mạng ra nước ngoài): `cd web && TURSO_DATABASE_URL=… TURSO_AUTH_TOKEN=… node --no-warnings --import ./tests/register.mjs scripts/backfill.ts --days 30 --dry-run`

## 3. Xem log

- **GitHub:** *Actions → Data snapshot →* chọn lượt chạy. Phần *Summary* có dạng `items=67 ms=… gold:ok/8 fx:ok/23 interest:ok/36`; backfill và acceptance in bảng markdown.
  - `gh run list --workflow snapshot.yml --limit 5`
  - `gh run view <id>`
- **Vercel:** *Project → Logs*, lọc `/api/cron/snapshot` hoặc `[data]`.
  - Lỗi ghi DB in dạng `[data] cron snapshot lỗi ghi DB – …`.
  - Last-good đọc từ DB lỗi in dạng `[data] <resource>: không đọc được last-good từ DB – …`.
- **DB:** đếm và kiểm tra nhanh.
  ```sql
  SELECT resource, COUNT(*), MIN(captured_day), MAX(captured_day) FROM data_snapshot GROUP BY resource;
  ```

## 4. Lịch sử đọc ra

`GET /api/data/history?resource=gold&item=pnj-sjc&range=30d` → `[{ date: "YYYY-MM-DD", value, unit }]`

- `range` chỉ nhận `7d | 30d | 90d | 365d`.
- **Chỉ trả ngày có dữ liệu thật**: không nội suy, không fill 0. Header `X-Data-Since` là ngày sớm nhất.
- Cache 1 giờ (`s-maxage=3600`, Data Cache có ngày giờ VN trong khoá).

| resource | item |
|---|---|
| gold | `pnj-sjc pnj-n24k pnj-24k pnj-22k pnj-75 pnj-58-5 pnj-41 world-xau` |
| fx | mã ISO (`USD`, `EUR`, …) |
| interest | `<bank>-<kỳ hạn>`, ví dụ `vietinbank-12m`, `agribank-kkh` |

Giá trị lưu cho mỗi resource:

| Resource | Giá trị | Đơn vị |
|---|---|---|
| gold | giá bán | `VND/lượng`; `world-xau` là `USD/oz` |
| fx | tỷ giá chuyển khoản Vietcombank (mã VCB không có → trung bình open.er-api) | `VND` |
| interest | lãi suất | `%/năm` |

**Backfill (2.5):**

| Mục | Nguồn lịch sử công khai | Trạng thái |
|---|---|---|
| Vàng PNJ, 7 mục | `edge-api.pnj.io/…/get-gold-price-history?date=YYYYMMDD` | Có. Đã nạp 365 ngày: **305 ngày có dữ liệu từ 09/12/2025**, Chủ nhật và ngày nghỉ PNJ không cập nhật nên bỏ trống |
| Ngoại tệ, 20 mã VCB | `vietcombank.com.vn/api/exchangerates?date=YYYY-MM-DD` | Có. Đã nạp **365/365 ngày từ 09/12/2025** |
| `world-xau`, TWD/LAK/KHR (open.er-api), lãi suất | không có | **Không backfill được, bắt đầu tích luỹ từ ngày cron chạy lần đầu.** Trang dùng `X-Data-Since` để hiện "dữ liệu từ dd/mm/yyyy" |

Ngày mà nguồn không trả, hoặc trả bản của ngày khác (ví dụ ngày nghỉ), được **bỏ qua** và ghi vào danh sách "thiếu" của báo cáo.
