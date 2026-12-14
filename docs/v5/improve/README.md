# Cải tiến "Website của Trọng Đại" – ghi chú triển khai

Ảnh chụp mobile (360 / 390 / 430) nằm cùng thư mục này. Mẫu biến môi trường đầy đủ: `web/.env.example`.

## Biến môi trường mới

| Biến | Bắt buộc | Mặc định | Ý nghĩa |
|---|---|---|---|
| `PAYMENT_WEBHOOK_ENABLED` | không | (tắt) | `1` mới bật `POST /api/payment/webhook`. Tắt → luôn 404, không đọc body. |
| `PAYMENT_WEBHOOK_TOKEN` | khi bật | – | Token ≥ 24 ký tự; gửi qua `Authorization: Bearer …` hoặc `x-webhook-token`. |
| `PAYMENT_WEBHOOK_SECRET` | khi bật | – | Secret ≥ 32 ký tự; `x-signature` = HMAC-SHA256 hex của raw body (cho phép tiền tố `sha256=`). Đặt cả token lẫn secret → yêu cầu cả hai. |
| `SUPPORT_EMAIL` | không | – | Email hỗ trợ hiện ở khối "Cần hỗ trợ…" và `/ho-tro`. |
| `SUPPORT_URL` | không | – | Link hỗ trợ ngoài (form, trang FAQ…), chỉ nhận `https://`. |
| `TELEGRAM_BOT_USERNAME` | đã có | – | Tên bot (không có `@`) cho nút "Mở bot Telegram" – lệnh `/hotro`. |
| `MONID_API_KEY` | không | – | Key Monid (`monid_live_…`) cho dữ liệu YouTube / TikTok / Reddit miễn phí (`/xu-huong`…). Thiếu → tính năng tự ẩn. Xem [monid.md](monid.md). |
| `MONID_ENABLED` | không | – | `0` = tắt tạm mọi tính năng Monid. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | TODO | – | Chưa dùng. Đăng nhập Google cần tạo OAuth client (miễn phí) rồi mới làm. |

Đặt trên Vercel: Project → Settings → Environment Variables (Preview trước, Production sau khi duyệt). Không commit giá trị thật.

## Webhook thanh toán (scaffold – đang TẮT)

- Payload chấp nhận: `transactionId|id|referenceCode`, `amount|transferAmount`, `description|content|memo`, `timestamp|transactionDate|when`.
- Nội dung chuyển khoản: `ATF <mã đơn 8 ký tự> [U<userId 8 ký tự>]`; vẫn nhận mẫu cũ `NAPVIP_<user8>`.
- Ghi bảng `payment_log` (Turso), khoá duy nhất `(provider, transaction_id)`, `INSERT OR IGNORE` → gọi lại không tạo bản ghi trùng (`{ ok: true, duplicate: true }`).
- Mã trả về: 404 (tắt) · 413 (> 32 KB) · 401 (sai token/chữ ký) · 400 (thiếu trường) · 503 (chưa có DB) · 200.
- Chỉ ghi log, **không** cấp quyền gì và **không** hiện trạng thái "tự động" trên UI. Mọi tính năng vẫn miễn phí; quyên góp là tự nguyện.
- Thêm cổng mới: hiện thực `PaymentProvider` trong `web/lib/payment/provider.ts`.

## Kiểm tra cục bộ (từ `web/`)

```
npm test
npx eslint . --max-warnings=0
rm -rf .next/types && npx tsc --noEmit -p .
bash scripts/leak-scan.sh
bash scripts/http-check.sh http://localhost:3000
node --no-warnings --conditions=react-server --import ./tests/register.mjs scripts/seo-audit.ts --base http://localhost:3000 --pace
```
