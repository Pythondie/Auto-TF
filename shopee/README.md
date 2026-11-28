# Shopee Xu – điểm danh tự động (GitHub Actions)

Mỗi ngày workflow `Shopee Coins Check-in` mở trang **Shopee Xu** bằng phiên đăng nhập đã lưu (cookie), bấm điểm danh, rồi báo kết quả về Telegram.

> Tham khảo: [`m10306146/shopee-coins-collector`](https://github.com/m10306146/shopee-coins-collector) (Puppeteer, bản TypeScript của [`wdzeng/shopee-coins-bot`](https://github.com/wdzeng/shopee-coins-bot)).

## Dự án tham khảo hoạt động thế nào, bản này khác gì

| | `shopee-coins-collector` | Bản này |
|---|---|---|
| Đăng nhập | Tài khoản + mật khẩu; lần đầu phải xác minh bằng link SMS | **Không dùng mật khẩu**, chỉ dùng cookie (`storage_state`) bạn tự tạo trên máy |
| Lưu phiên | Cookie mã hóa AES, lưu bằng `actions/cache` (key có `run_id`, `restore-keys` lấy bản mới nhất) | Giống vậy: `storage_state` mã hóa bằng `openssl` AES-256, mỗi lần chạy thành công lại lưu bản mới |
| Điểm danh | Tìm nút theo chữ: `今日簽到獲得` (nhận) / `明天再回來領取` (đã nhận) | Tìm nút theo chữ (Việt/Anh/Trung, ghi đè được bằng biến môi trường), thêm theo dõi API `/mkt/coins/…checkin…` |
| Captcha / OTP | Thoát với mã lỗi | **Dừng ngay**, chụp màn hình và **gửi Telegram kèm ảnh**. Không cố vượt Captcha |
| Nền tảng | shopee.tw | shopee.vn (đổi được bằng biến `SHOPEE_DOMAIN`) |

## Cài đặt

### 1. Tạo phiên đăng nhập (trên máy của bạn)

```bash
pip install patchright
patchright install chromium
python shopee/save_session.py
```

Trình duyệt sẽ mở trang đăng nhập Shopee. **Bạn tự đăng nhập** (giải captcha, nhập OTP nếu được hỏi). Khi đã thấy trang Shopee Xu thì quay lại terminal và nhấn Enter. Script tạo ra:

- `shopee_state.json`: phiên đầy đủ
- `shopee_state.b64`: bản nén, dùng làm secret

### 2. Thêm secrets (Settings → Secrets and variables → Actions)

| Secret | Bắt buộc | Nội dung |
|---|---|---|
| `SHOPEE_STORAGE_STATE` | ✅ | Nội dung file `shopee_state.b64` (`gh secret set SHOPEE_STORAGE_STATE < shopee_state.b64`) |
| `TELEGRAM_BOT_TOKEN`, `ADMIN_CHAT_ID` | ✅ | Dùng chung với Microsoft Rewards checker |
| `SHOPEE_STATE_KEY` | Nên có | Chuỗi ngẫu nhiên dài, dùng để mã hóa phiên lưu trong cache. Có khóa này thì cookie được làm mới sau mỗi lần chạy, lâu hết hạn hơn |

Tùy chọn: biến `SHOPEE_DOMAIN` (Variables) nếu dùng nước khác, ví dụ `shopee.co.th`.

**Xóa** `shopee_state.json` / `.b64` trên máy sau khi đã thêm secret. Ai có file này đều đăng nhập được tài khoản của bạn.

### 3. Chạy thử

Vào **Actions → Shopee Coins Check-in → Run workflow**. Lịch tự động: **08:23 sáng** giờ Việt Nam mỗi ngày.

## Thông báo Telegram

| Tình huống | Tin nhắn | Mã thoát |
|---|---|---|
| Điểm danh xong / hôm nay đã điểm danh | ✅ / ☑️ | 0 |
| Phiên hết hạn (bị chuyển về trang đăng nhập) | 🔑 + hướng dẫn chạy lại `save_session.py` | 2 |
| Gặp **Captcha** | 🧩 + ảnh chụp màn hình | 3 |
| Yêu cầu **OTP** / xác minh danh tính | 🔐 + ảnh chụp màn hình | 4 |
| Không tìm thấy nút (giao diện thay đổi) | ⚠️ + ảnh chụp màn hình | 5 |

Nếu Shopee đổi chữ trên nút, đặt biến môi trường `CLAIM_TEXT_RE` / `CLAIMED_TEXT_RE` (regex) trong bước `Check in` của workflow.

## Lưu ý

- **IP của GitHub nằm ở nước ngoài** (thường là Mỹ, thuộc trung tâm dữ liệu). Shopee hay bắt captcha hoặc chặn những IP này, nên có thể ngày nào cũng gặp 🧩. Script được viết để dừng và báo cho bạn, chứ không vượt captcha. Muốn ổn định hơn thì chạy trên máy hoặc server ở Việt Nam (self-hosted runner).
- Tự động hóa có thể trái điều khoản sử dụng của Shopee. Hãy dùng trên tài khoản của chính bạn và tự chịu rủi ro.
