# Cảnh báo giá trả phí (Task 47)

Bot Telegram nhắn ngay khi giá vàng / ngoại tệ chạm mức người dùng đặt. Cron GitHub Actions kiểm tra **mỗi 10 phút**.
Đây là nguồn thu từ sản phẩm web – Actions chỉ gọi 1 endpoint của chính repo này (đúng điều khoản GitHub, không bán / cho thuê tài nguyên Actions).

## Gói

| Gói | Giá (mặc định) | Quyền lợi |
| --- | --- | --- |
| Miễn phí | 0đ | 1 cảnh báo “trên / dưới” đang bật |
| Pro 30 ngày | 29.000đ (`ALERT_PRICE_MONTH`) | 20 cảnh báo + cảnh báo biến động % |
| Pro 365 ngày | 199.000đ (`ALERT_PRICE_YEAR`) | như trên |

Mua thêm được cộng dồn. Hết hạn: bot nhắc trước 3 ngày (1 lần); hết hạn thì giữ 1 cảnh báo “trên / dưới” cũ nhất, phần còn lại **tạm dừng** (không xoá) và tự bật lại khi gia hạn.

## Lệnh bot

| Lệnh | Ý nghĩa |
| --- | --- |
| `/canhbao` | hướng dẫn + danh sách cảnh báo + gói hiện tại |
| `/canhbao sjc tren 140` | vàng miếng SJC bán ≥ 140 triệu/lượng (vàng: số < 1000 hiểu là triệu) |
| `/canhbao nhan duoi 130,5` | nhẫn trơn 999.9 (pnj:N24K) bán ≤ 130,5 triệu |
| `/canhbao usd duoi 25.900` | ngoại tệ Vietcombank (giá bán; thiếu thì giá giữa) |
| `/canhbao xau > 4000` | vàng thế giới USD/oz |
| `/canhbao sjc 1%` | (Pro) báo mỗi lần giá lệch ≥ 1% so với mốc, rồi đặt lại mốc |
| `/xoa 12` | xoá cảnh báo #12 (chỉ của chính mình) |
| `/pro` | chọn gói → bot gửi ảnh VietQR |
| `/start canhbao`, `/start pro` | deep link từ trang `/canh-bao` |
| `/cap <telegram_id> <ngày>` | (admin) tặng / cộng ngày Pro |
| `/doanhthu` | (admin) số người Pro, cảnh báo, doanh thu 30 ngày / tổng |

## Thanh toán – dùng tài khoản quyên góp sẵn có

Không thêm cổng thanh toán. Bot tạo đơn (`pro_order`, mã 8 ký tự `[A-Z2-9]`) và gửi ảnh
`img.vietqr.io/image/{BANK_ID}-{BANK_ACCOUNT_NO}-compact2.png?amount=…&addInfo=ATF <mã>` – cùng tài khoản BIDV của trang `/quyen-gop` (`lib/donation.js`).

1. **Xác nhận tay (mặc định):** người mua bấm “Tôi đã chuyển khoản” → admin (`ADMIN_TELEGRAM_ID`) nhận tin kèm nút **✅ Đã nhận tiền / ❌ Chưa thấy**. Chống spam: 10 phút / lần mỗi đơn.
2. **Tự động (tuỳ chọn):** bật `PAYMENT_WEBHOOK_ENABLED=1` + `PAYMENT_WEBHOOK_TOKEN` (hoặc `PAYMENT_WEBHOOK_SECRET`) và cho dịch vụ báo biến động số dư (Casso, SePay…) gọi `POST /api/payment/webhook`. Giao dịch mới có `ATF <mã>` và đủ tiền → kích hoạt ngay, báo người mua + admin; thiếu tiền → báo admin xử lý tay.

Kích hoạt idempotent: `UPDATE pro_order SET status='paid' … WHERE status='pending'` – webhook và admin bấm cùng lúc vẫn chỉ cộng 1 lần.
Chưa cấu hình tài khoản (`BANK_ACCOUNT_NO`) → `/pro` báo “sắp mở”, mọi người dùng gói miễn phí.

## Cron

- `.github/workflows/alerts.yml`: `*/10 * * * *` → `GET /api/cron/alerts` (Bearer `CRON_SECRET`, hoặc `sha256("atf-cron:"+GH_PAT)`).
- Route: xác thực trước → đọc giá qua `getData("gold"|"fx")` (cùng Data Cache với `/gia-vang`, `/ty-gia`) → với mỗi cảnh báo đang bật: thoả điều kiện thì **giữ chỗ trước khi gửi** (`claimFire`, UPDATE có điều kiện) → gửi Telegram.
- Người dùng chặn bot (403 / chat not found) → cảnh báo bị xoá. Thiếu giá một mã → bỏ qua lượt này (không đoán).
- 404 (chưa deploy) / 503 chưa cấu hình DB hoặc bot → notice, không đỏ.
- Ước tính: 4.320 lượt / tháng (~0,4% hạn mức 1M invocation Vercel Hobby).

## Bảng (Turso, tự tạo)

- `alert_user(chat_id PK, plan_until, created_at, remind_at, expired_notice_at)`
- `price_alert(id, chat_id, instrument, kind above|below|move, target, base, status active|fired|deleted|paused, created_at, fired_at, fired_value, fire_count)`
- `pro_order(id PK, chat_id, plan, days, amount, status pending|paid|cancelled, created_at, paid_at, paid_by, paid_amount, claimed_at)`
- Giao dịch webhook vẫn ghi `payment_log` (UNIQUE provider + transaction_id).

## ENV

`TELEGRAM_BOT_TOKEN`, `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN`, `ADMIN_TELEGRAM_ID`, `BANK_ID` / `BANK_ACCOUNT_NO` / `BANK_ACCOUNT_NAME` / `BANK_NAME`,
tuỳ chọn `ALERT_PRICE_MONTH`, `ALERT_PRICE_YEAR`, `PAYMENT_WEBHOOK_*`.

## Bản cửa hàng

`/canh-bao` nằm trong `STORE_HIDDEN_PATHS` (thanh toán ngoài Google Play) – giống `/quyen-gop`.

## Kiểm thử

`web/tests/alerts.test.mjs` (SQLite thật trong bộ nhớ): cú pháp lệnh, điều kiện bắn, giới hạn gói, chống bắn trùng khi 2 cron chồng nhau, đơn Pro (mã khớp `parseMemo`, dùng lại đơn đang chờ, thiếu tiền, cộng dồn, admin + webhook không cộng 2 lần), hết hạn → tạm dừng / bật lại, webhook gọi kích hoạt đúng 1 lần.
