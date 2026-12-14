# Monid – dữ liệu YouTube / TikTok / Reddit miễn phí

Web dùng nhóm công cụ **Simple Free Tools** (provider `sft`) của Monid qua REST API (`https://api.monid.ai`).
Không cài CLI, không thêm thư viện. Thiếu key → mọi tính năng dưới đây **tự ẩn** (trang 404, không vào sitemap,
không hiện nút).

## Bật lên (1 lần, ~2 phút)

1. Vào <https://app.monid.ai> → đăng ký (không cần thẻ).
2. **Access → API keys** (<https://app.monid.ai/access/api-keys>) → tạo key, quyền tối thiểu `runs:create` + `runs:read`.
   Key chỉ hiện 1 lần, dạng `monid_live_…`.
3. (Khuyên dùng) **Controls**: đặt Budget = `$0` và Run cap = `$0` → Monid chặn mọi lượt có phí ở phía họ.
4. Thêm secret `MONID_API_KEY` vào GitHub (Settings → Secrets and variables → Actions). Lần deploy kế tiếp
   `deploy.yml` tự truyền sang Vercel (hoặc đặt thẳng trong Vercel → Settings → Environment Variables).
5. Tắt tạm không cần xoá key: Variable `MONID_ENABLED=0`.

## Khoá 0 đồng (lib/monid/core.ts)

| Lớp | Cách chặn |
| --- | --- |
| Allowlist | Chỉ gọi `FREE_ENDPOINTS` (`/free/youtube/*`, `/free/tiktok/*`, `/free/reddit/*`), provider `sft`. |
| `maxCost: 0` | Gửi trong mọi lượt chạy → Monid từ chối lượt có ước tính > 0 (400 `MAX_COST_EXCEEDED`, không trừ tiền). |
| Kiểm tra giá | Kết quả có `price.amount.value > 0` → bỏ kết quả. |
| Hạn mức riêng | 150 lượt/ngày, 40 lượt/giờ (hạn free của Monid: 200/ngày, 50/giờ; reset 00:00 UTC = 07:00 VN). Mỗi tính năng: Xu hướng 40, AI Viết 60, Rạp phim 50 / ngày. Đếm bằng Upstash (dùng chung mọi instance), không có thì đếm trong bộ nhớ. |
| Nghỉ tạm | Monid 429 → ngừng gọi theo `Retry-After` (mặc định 15 phút). Nguồn lỗi → khoá đó nghỉ 10–60 phút. |
| Kết quả rỗng | 404 / không có dữ liệu → hoàn lượt (Monid cũng không tính). |

## Tính năng

### 1. `/xu-huong` – Xu hướng mạng xã hội

- 3 chủ đề (Công nghệ, Giải trí, Tài chính) × 3 nguồn (YouTube search, TikTok search, Reddit subreddit "hot").
- Data Cache 8 giờ / (chủ đề, nguồn) → tối đa ~27 lượt/ngày. Mỗi khối ghi "Cập nhật lần cuối: HH:mm, DD/MM/YYYY ·
  Nguồn: …". Nguồn lỗi → bản tốt gần nhất (≤ 3 ngày) kèm ghi chú, không có → "Chưa có dữ liệu".
- Chỉ ảnh YouTube (`i.ytimg.com`, link ổn định). Ảnh TikTok / Reddit là link có hạn dùng nên không hiện.
- Sửa chủ đề / từ khoá: `TOPICS` trong `web/lib/monid/trends.ts`.

## Kiểm tra cục bộ

```bash
cd web
node --no-warnings --conditions=react-server --test --import ./tests/register.mjs tests/monid.test.mjs
```

Thử trang mà không có mạng tới Monid: tạo hook giả lập `fetch` cho `https://api.monid.ai/` rồi chạy
`MONID_API_KEY=monid_live_test… NODE_OPTIONS="--import ./hook.mjs" npx next start`.
