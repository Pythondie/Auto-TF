# Monid – dữ liệu YouTube / TikTok / Reddit / Instagram miễn phí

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

- 3 chủ đề (Công nghệ, Giải trí, Tài chính) × 4 nguồn (YouTube search, TikTok search, Reddit subreddit "hot", Instagram bài gần đây của 1 tài khoản/chủ đề). 12 lượt / lần làm mới, ~36 / ngày (hạn tính năng 48).
- Data Cache 8 giờ / (chủ đề, nguồn) → tối đa ~27 lượt/ngày. Mỗi khối ghi "Cập nhật lần cuối: HH:mm, DD/MM/YYYY ·
  Nguồn: …". Nguồn lỗi → bản tốt gần nhất (≤ 3 ngày) kèm ghi chú, không có → "Chưa có dữ liệu".
- Chỉ ảnh YouTube (`i.ytimg.com`, link ổn định). Ảnh TikTok / Reddit / Instagram là link có chữ ký, hết hạn nên không hiện.
- Sửa chủ đề / từ khoá: `TOPICS` trong `web/lib/monid/trends.ts`.

### 2. AI Viết – lấy lời thoại từ video

- Tab **Caption** và **Tóm tắt** có thêm ô "Lấy lời thoại từ video YouTube / TikTok" (chỉ hiện khi đã bật Monid).
- Dán link (YouTube `watch` / `youtu.be` / Shorts, TikTok `@user/video/…` hoặc `vm.tiktok.com`). Lời thoại được điền
  vào ô nội dung (cắt theo giới hạn của chế độ), kèm **câu mở đầu (hook)**: phần nói trong 30 giây đầu.
  Sau đó dùng nút Tóm tắt / Viết caption như bình thường (lượt AI tính như cũ).
- `POST /api/video-transcript`:
  - bucket "heavy" 5 lượt/phút/IP; 8 video/ngày/IP; hạn tính năng 60 lượt/ngày;
  - cache 7 ngày theo video, nên một video dán lại không tốn thêm lượt;
  - video không có phụ đề → 422, hiện câu báo rõ ràng.

### 3. Rạp phim – "Mọi người nói gì"

- Trang phim `/cinema/<id>` có thêm khối bình luận nổi bật dưới trailer YouTube (TMDB) và bài thảo luận trên Reddit
  (chỉ giữ bài có nhắc đúng tên gốc của phim).
- Chỉ tải khi người xem cuộn tới (`GET /api/movies/<id>/social`); cache 3 ngày theo trailer / tên phim → tối đa
  2 lượt / phim / 3 ngày; hạn tính năng 50 lượt/ngày.
- Bình luận hiển thị chữ thuần + ghi rõ nguồn, kèm ghi chú "nội dung người dùng, không kiểm duyệt".

## Kiểm tra cục bộ

```bash
cd web
node --no-warnings --conditions=react-server --test --import ./tests/register.mjs tests/monid.test.mjs
```

Thử trang mà không có mạng tới Monid: tạo hook giả lập `fetch` cho `https://api.monid.ai/` rồi chạy
`MONID_API_KEY=monid_live_test… NODE_OPTIONS="--import ./hook.mjs" npx next start`.

## Chạy nền + poll (không bắt người xem chờ nguồn chậm)

Monid có lúc mất ~60 s (reddit/search). Thiết kế hiện tại:

- **Server trả sớm**: `startOrJoin(jobKey, work, waitMs)` (`lib/monid/server.ts`) chờ tối đa 2,5 s (Rạp phim) / 3 s (lời thoại) / 4 s (Xu hướng). Chưa xong → trả `pending` (Rạp phim), `202 {pending, job}` (lời thoại) hoặc trang có thông báo "đang lấy".
- **Lượt Monid chạy tiếp nền** bằng `after()` (Vercel fluid compute), hạn 110 s (`BACKGROUND_DEADLINE_MS`), route `maxDuration = 150`. Kết quả ghi vào cache, nên lần poll sau chỉ là cache hit.
- **Không tính phí trùng**: request đến cùng instance nhập vào job đang chạy (Map trong tiến trình). Instance khác gửi cùng `Idempotency-Key`, Monid giữ request đó tới khi lượt gốc xong và trả cùng `runId`, không tính lượt mới.
- **Client** `app/_lib/poll.js` (`pollUntil`): gọi lại với giãn cách tăng dần 2,5 s → 8 s, tạm dừng khi tab ẩn, huỷ khi rời trang (AbortController), tối đa 140–150 s. Phần nào xong hiện ngay (bình luận / Reddit độc lập). `/xu-huong` dùng `router.refresh()` (`AutoRefresh.js`).
- **Lời thoại**: `GET ?job=` chỉ hợp lệ khi có vé 10 phút do POST tạo (POST đã qua CSRF + giới hạn 8/ngày/IP), nên GET không thể kích hoạt video tuỳ ý. Thiếu vé → 410 `no_job`.
- **Làm nóng trước** `/api/cron/monid-warm` (gọi từ `snapshot.yml` mỗi 3 giờ): trả 202 ngay, rồi ở nền làm mới 3 chủ đề Xu hướng (cache 8 h) và "Mọi người nói gì" của 8 phim thịnh hành (cache 3 ngày, nên phim cũ chỉ là cache hit). `?wait=1` để kiểm tra tay. Hạn mức tính năng (cinema 50 / trend 40 / ngày) vẫn áp dụng.

## Instagram (đã khảo sát bằng `data-probe` target=monid-catalog)

- Endpoint miễn phí: `/free/instagram/posts|reels|profile|comments`, **chỉ theo tài khoản** (`handle`), không có tìm kiếm theo từ khoá. Web chỉ mở `posts` (`{handle, limit 1–36}`).
- Output: `{handle, posts:[{id, url, author:{handle, displayName}, text, mediaType, likes, comments, views?, postedAt, thumbnailUrl}]}`. Ảnh `thumbnailUrl` (cdninstagram, có `oe=` hết hạn) nên không hiện.
- Chạy **bất đồng bộ**: lần đầu trả 202 rồi hỏi `GET /v1/runs/{id}` (~10–40 s). Lần gọi lặp lại cùng Idempotency-Key trả **202 + COMPLETED + `output: null`**, nên `runFree` lấy kết quả qua `GET /v1/runs/{id}` (có test).
- Tài khoản mỗi chủ đề chọn trong `lib/monid/trends.ts` (`TOPICS[].instagram`). Đổi tài khoản thì chạy probe để kiểm tra trước (có tài khoản trả rỗng, ví dụ `theverge`).
- Tài khoản đang dùng: Công nghệ `techcrunch`, Giải trí `netflix`, Tài chính `cafef.vn`, đều đã thử có ≥ 6 bài. Đã thử nhưng ít hoặc rỗng: `genk.vn` (1 bài), `theverge`, `tinhte.vn`, `kenh14.vn`. Có dữ liệu nhưng chưa dùng: `vnexpress.official`, `bloombergbusiness`, `mkbhd`.
- **Giới hạn tần suất riêng của Instagram**: lượt thứ 4 trong khoảng 1 phút bị 429. Một lượt 429 từ `/free/instagram/*` chỉ tạm nghỉ Instagram (`atf:monid:cooldown:instagram`, Retry-After hoặc 5 phút), không chặn Rạp phim / AI Viết. 429 từ nguồn khác vẫn tạm nghỉ toàn bộ.
- Probe dùng chung key với production. Mỗi lần probe nên dưới 3 lượt Instagram.

## Tiện ích TikTok · Instagram (`/mang-xa-hoi`, ứng dụng `social` trên Sảnh)

- **Route duy nhất** `app/api/social/route.js` (không đặt `maxDuration`, nên vào nhóm function mặc định; Hobby giới hạn 12). Có 5 action: `account` (TikTok/Instagram), `reels` (Instagram), `post` (link bài), `transcript` (TikTok), `search` (TikTok). Mẫu giống lời thoại: POST tạo vé 10 phút, chờ 3 s rồi trả `202 {pending, job}`, client gọi `GET ?job=`. Khoá job chỉ nhận dạng chuẩn hoá (`lib/monid/social-core.ts` `parseJob`).
- **Số lượt Monid mỗi lần tra**: tài khoản 2 (profile + videos/posts, chạy song song), Reels 1 (chỉ gọi khi bấm tab), link TikTok 2 (`/free/tiktok/video` + comments), link Instagram 1 (comments, vì chưa có nguồn miễn phí cho số liệu một bài lẻ), lời thoại 1 (dùng chung cache 7 ngày với AI Viết), tìm kiếm 1.
- **Hạn mức**: bucket `social` 45/ngày (nằm trong 150/ngày của web), 15 lần/ngày/IP, middleware "heavy" 5 POST/phút/IP. Kết quả cache 6 giờ theo tài khoản / link / từ khoá. Lỗi tạm thời (hết lượt, 429, timeout) không được cache.
- **Output đã đo (2026-11-28, data-probe)**:
  - profile: `{handle, displayName, bio, followers, following, posts, verified, private, avatarUrl, url, externalUrl?, likes? (TikTok)}`;
  - tiktok/videos và search: `{handle|query, videos:[{id, url, author:{handle, displayName}, text, likes, comments, shares, views, durationSeconds, postedAt, thumbnailUrl}]}`;
  - instagram/reels: `{handle, nextCursor, reels:[…]}`;
  - comments: `{comments:[{id, author, text, likes, replies, postedAt}], videoId|postId}`;
  - tiktok/video: một object như trên, kèm `hashtags`;
  - tiktok/transcript: `{videoId, language, text, segments}`. Video chỉ có nhạc trả `output: null` (báo "không có lời thoại").
- `/free/tiktok/video` và `/free/tiktok/transcript` không có trong catalog công khai nhưng chạy được với giá 0. Nếu sau này bị gỡ, phần số liệu sẽ trống (bình luận vẫn hiện) hoặc lời thoại báo lỗi; không tốn phí vì vẫn có `maxCost: 0`.
- Không hiện avatar / ảnh bìa: link CDN có chữ ký, hết hạn sau vài giờ, và CSP chặn host lạ.
