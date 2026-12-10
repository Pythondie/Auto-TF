# Bản tin sáng – kênh push (spec v5 Phase 4)

Giữ người dùng không phụ thuộc Google: mỗi sáng 07:30 (giờ VN) gửi **tối đa 1 tin/người/ngày**: giá vàng miếng SJC (mua/bán, chênh lệch so với hôm trước), USD/VND, lãi suất tiết kiệm cao nhất, kèm 1 link chi tiết và cách huỷ. Không quảng cáo. Chi phí: 0 đồng.

## Luồng

```
Website /nhan-tin ──"Nhận qua Telegram"──▶ t.me/<bot>?start=nhantin
Bot: /start nhantin | /nhantin ──▶ subscriber 'pending' + token 256 bit ──▶ tin có nút "Xác nhận nhận tin" (callback sb_<token>)
Bấm nút (chỉ chủ chat đó; tin bị chuyển tiếp → từ chối) ──▶ 'active'

Website /nhan-tin (form email) ──POST /api/subscribe {channel:"email", target}──▶ 'pending' + thư xác nhận (Resend)
Bấm link GET /api/subscribe/confirm?token=… ──▶ 'active' ──303──▶ /nhan-tin?trang-thai=da-xac-nhan

GitHub Actions push.yml 00:30 UTC ──GET /api/cron/push (Bearer)──▶ listDue(ngày VN) ──batch 25, nghỉ 1 s──▶
  với từng người: claimToday (UPDATE có điều kiện) RỒI MỚI gửi  ⇒ chạy lại / 2 cron chồng nhau vẫn chỉ 1 tin
  Telegram 403 / chat not found, email 422 ──▶ 'unsubscribed'

Huỷ: /huy trong bot · link /api/subscribe/huy?token=… trong mọi tin/thư · chặn bot (my_chat_member kicked)
```

- Dữ liệu tin lấy từ Data Cache Phase 1 (`getData`) và DB lịch sử (`readSeries`) – **không gọi nguồn trực tiếp ngoài TTL**. Thiếu nguồn nào thì bỏ dòng đó (không điền 0); không có số liệu nào thì không gửi. Nguồn đang dùng bản dự phòng thì tin ghi rõ giờ của số liệu.
- `/homnay`: gửi lại bản hôm nay theo yêu cầu (người dùng tự hỏi, không tính vào lượt tự động; giới hạn 5 lần/10 phút).
- Link xác nhận hết hạn sau 7 ngày; yêu cầu gửi lại tin/thư xác nhận bị chặn trong 10 phút (chống spam địa chỉ người khác). API trả câu chung, không lộ email nào đã đăng ký.
- Link xác nhận/huỷ được middleware miễn kiểm tra header trình duyệt (chỉ GET, vì người dùng bấm từ Telegram hoặc ứng dụng email) nhưng vẫn chịu giới hạn 5 lần/phút/IP. Token sai trả 404, không ghi gì.

## Bảng `subscriber` (Turso / SQLite)

| cột | kiểu | ghi chú |
|---|---|---|
| id | INTEGER PK AUTOINCREMENT | |
| channel | TEXT | `tg` \| `email` |
| external_id | TEXT | chat_id hoặc email viết thường; UNIQUE (channel, external_id) |
| status | TEXT | `pending` \| `active` \| `unsubscribed` |
| token | TEXT UNIQUE | 32 byte base64url; dùng cho nút xác nhận và link huỷ |
| created_at, confirmed_at, last_sent_at, confirm_sent_at | INTEGER | ms epoch (biến thể SQLite của timestamptz) |
| last_sent_day | TEXT | ngày VN đã gửi – chống trùng theo ngày |

## ENV

| Biến | Bắt buộc | Ý nghĩa |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | có (đã có) | bot hiện tại; webhook đã đặt trong deploy.yml |
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | có (đã có) | bảng `subscriber` tự tạo lần đầu |
| `CRON_SECRET` (hoặc suy ra từ `GH_PAT`) | có (đã có) | Bearer cho `/api/cron/push` |
| `TELEGRAM_CHANNEL_ID` | không | kênh công khai của chủ site; bot phải là admin kênh |
| `RESEND_API_KEY`, `EMAIL_FROM` | không | bật kênh email (Resend free: 100 thư/ngày, không cần thẻ; cần xác minh tên miền gửi) |
| `EMAIL_DAILY_CAP` | không | trần thư digest/lần chạy, mặc định 90 |

Thiếu `RESEND_API_KEY` thì kênh email tắt hẳn: form email ẩn và API trả 503.

## Zalo

Zalo chưa tích hợp vì gói miễn phí bị hạn chế, còn ZNS là dịch vụ trả tiền. Chỉ thêm nút “Theo dõi Zalo OA” khi chủ site đã có OA; lượt này không có OA nên chưa thêm.

## Nghiệm thu

`web/scripts/push-acceptance.ts` khởi động `next start` thật, dùng DB (Turso hoặc bản giả lập Hrana) cùng Telegram và Resend giả lập trong script, rồi chạy 15 kiểm tra. Kết quả lưu ở `docs/v5/phase4/acceptance.json`.
