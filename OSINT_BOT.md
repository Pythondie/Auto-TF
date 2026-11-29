# OSINT Telegram Bot

Bot Telegram thu thập **thông tin công khai, thụ động** về một tên miền hoặc IP, phục vụ kiểm thử bảo mật **có ủy quyền**.

> ⚖️ Chỉ quét hệ thống bạn sở hữu hoặc đã được ủy quyền kiểm thử bằng văn bản. Bot không quét cổng và không gửi payload. Nó chỉ đọc DNS, HTTP header và chứng chỉ SSL như một trình duyệt bình thường, cộng với dữ liệu Shodan có sẵn.

## Lệnh

| Lệnh | Ví dụ |
|---|---|
| `/scan <tên miền \| URL \| IP>` | `/scan example.com`, `/scan https://example.com:8443`, `/scan 203.0.113.10` |
| `/help` | Hướng dẫn và phạm vi được phép quét |

Bot **chỉ trả lời `ADMIN_CHAT_ID`**. Tin nhắn từ người khác bị bỏ qua, không có phản hồi nào.

## `perform_osint(target)` làm gì

1. **DNS** (`socket`): danh sách IPv4/IPv6 và reverse DNS.
2. **HTTP** (`requests`): thử HTTPS rồi HTTP; mã trạng thái, chuỗi chuyển hướng, `Server`, `X-Powered-By` và các header lộ công nghệ khác; kiểm tra thiếu header bảo mật (HSTS, CSP, X-Frame-Options…).
3. **SSL/TLS** (`ssl`): xác thực chứng chỉ, ngày hết hạn (🟢 trên 30 ngày / 🟡 8–30 ngày / 🔴 từ 7 ngày trở xuống hoặc không hợp lệ), đơn vị cấp, SAN, phiên bản TLS, cipher.
4. **Shodan** (nếu có `SHODAN_API_KEY`): tổ chức/ASN, vị trí, các cổng mở và CVE mà Shodan **đã ghi nhận**. Bot chỉ đọc dữ liệu đó, không yêu cầu Shodan quét mới.

### Các lớp bảo vệ
- Chỉ admin được ra lệnh. Thiếu `ADMIN_CHAT_ID` thì bot từ chối khởi động.
- `ALLOWED_TARGETS` (khuyên dùng): giới hạn phạm vi, ví dụ `example.com,203.0.113.10`. Các tên miền con được phép; `evil-example.com` thì không.
- Từ chối mục tiêu trỏ tới IP **không công khai** (127.x, 10.x, 192.168.x, 169.254.169.254…), để không ai dùng bot dò mạng nội bộ của runner.
- Mỗi lúc chỉ chạy một lượt quét, giới hạn 90 giây mỗi lượt.

## Cài đặt

**Secrets** (Settings → Secrets and variables → Actions):

| Tên | Bắt buộc | Ghi chú |
|---|---|---|
| `ADMIN_CHAT_ID` | ✅ | Đã có sẵn (dùng chung). Nhiều ID thì cách nhau bằng dấu phẩy |
| `OSINT_BOT_TOKEN` | Nên có | Token của **một bot riêng** tạo qua @BotFather. Không đặt thì dùng `TELEGRAM_BOT_TOKEN` |
| `SHODAN_API_KEY` | Tùy chọn | Lấy tại account.shodan.io |

**Variables:** `ALLOWED_TARGETS`, phạm vi được ủy quyền (khuyên dùng).

## Cách chạy trên GitHub Actions

GitHub Actions không chạy được một tiến trình 24/7 (mỗi job tối đa 6 giờ). Workflow `osint_bot.yml` có hai chế độ:

| Chế độ | Khi nào | Phản hồi | Chi phí phút Actions |
|---|---|---|---|
| **drain** (chạy tay; lịch mỗi giờ **đang tắt**) | Khi chạy tay, hoặc phút 17 mỗi giờ nếu bật lại `schedule` trong workflow | Xử lý các lệnh `/scan` đang chờ rồi thoát | Khoảng 1 phút/lần, tức khoảng 720 phút/tháng nếu bật lịch |
| **poll** (chạy tay: Actions → Run workflow) | Khi bạn đang kiểm thử | Trả lời ngay | Bằng số phút bạn chọn (tối đa 340) |

⚠️ Repo này **private**. Gói miễn phí có 2.000 phút/tháng, dùng chung với Rewards checker và Shopee check-in. Chạy `poll` liên tục 24/7 sẽ tốn khoảng 44.000 phút/tháng, hết quota và làm **dừng luôn các workflow khác**. Vì vậy bot **chỉ chạy khi bạn bấm Run workflow**. Lịch `drain` mỗi giờ để sẵn trong workflow nhưng đang tắt (comment).

Chạy thử trên máy:
```bash
pip install -r requirements-osint.txt
export OSINT_BOT_TOKEN=... ADMIN_CHAT_ID=... ALLOWED_TARGETS=example.com
python osint_bot.py                # poll 340 phút
BOT_MODE=drain python osint_bot.py # xử lý lệnh đang chờ rồi thoát
```

### Dùng chung bot với web (webhook thanh toán VIP)

Web đặt **webhook** cho bot (`/api/telegram/webhook`) để nhận nút **Duyệt / Từ chối** nâng cấp VIP và xác nhận đăng nhập thành viên. Khi webhook đang bật, Telegram không cho dùng `getUpdates`. Vì vậy `osint_bot.py` sẽ:

1. Gỡ webhook tạm thời khi khởi động.
2. Chạy `/scan` như bình thường.
3. **Đặt lại webhook khi dừng.** Secret là `TELEGRAM_WEBHOOK_SECRET`; nếu không đặt, secret được suy ra từ token bằng HMAC, giống phía web.

Hệ quả:
- Trong lúc bot OSINT đang chạy, nút Duyệt VIP tạm thời không phản hồi.
- Khi webhook đang bật, lệnh `/scan` gửi tới bot chỉ nhận được câu hướng dẫn.

Muốn tách hẳn hai việc này thì đặt secret `OSINT_BOT_TOKEN` là một bot riêng.
