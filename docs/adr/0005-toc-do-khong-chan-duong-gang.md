# Tốc độ: không để việc phụ chặn đường găng, dùng bfcache và tải trước theo ý định

Mọi trang đều render động, vì CSP dùng nonce mới cho mỗi request, nên không thể đưa HTML lên CDN. Vì vậy phải bớt những gì làm request chậm thêm, chứ không thể bỏ hẳn việc render. Mọi cách dưới đây đều 0 đồng và không thêm thư viện.

- **Rate limit không chặn (middleware).** Trang HTML và API thường quyết định ngay bằng hai nguồn: bộ đếm trong bộ nhớ của instance, và "số lượt còn lại" mà Upstash báo về ở lần trước. Số lượt này được trừ dần cho mỗi request đi qua. Lệnh Redis để đếm chung giữa các instance chạy nền trong `waitUntil`, và kết quả của nó ghi đè số lượt còn lại. Đo trên máy với Redis giả lập chậm 80 ms: TTFB trang giảm 98 → 13 ms, API giảm 85 → 2 ms. Vẫn chặn đúng: 75 request từ 1 IP cho 60 lần 200 và 15 lần 429. Với 3 instance, 150 request (8 song song) và giới hạn 60, chỉ lọt 67 request; bản cũ chờ Redis lọt 60. Route nặng (AI, OTP, đăng nhập), route admin và xem chung **vẫn chờ Redis** như cũ.
- **bfcache.** Middleware gửi `Cache-Control: private, no-cache` cho HTML thay cho `no-store` (mặc định của Next). Khi tự host (`next start`), bấm Quay lại / Tiến tới là trang hiện tức thì. **Trên Vercel không dùng được:** function của Next tự đặt lại `no-store`, và header đặt ở middleware hay ở `vercel.json` đều thua (đã đo bằng Lighthouse production). Chrome vẫn có bfcache cho trang `no-store`; khi cookie đổi thì trang bị xoá khỏi bfcache. Khi đăng xuất, "auth epoch" (`tocvinhuni:auth.epoch`) tăng lên; trang được khôi phục từ bfcache thấy epoch khác lúc nó mở thì tự tải lại.
- **Tải trước theo ý định (`IntentPrefetch`).** Khi chuột dừng trên link ≥ 65 ms, khi chạm / bấm xuống, hoặc khi Tab tới link, gọi `router.prefetch(href, { kind: "full" })`. Lúc bấm thật thì không cần request nào thêm: đo trên Chromium, trang hiện sau 68 ms. Giới hạn 10 lần / phút / tab, mỗi trang 1 lần / 4 phút. Bỏ qua link ngoài, `/api`, `/tai-ve`, deep link `/?app=` và chế độ tiết kiệm dữ liệu.
- **Ghi nhớ stale-while-revalidate cho Góc Deal trên trang chủ.** Bản ghi nhớ dưới 10 phút tuổi được trả ngay, còn việc đọc Turso (Tokyo, khoảng 100 ms từ sin1) chạy nền. Trang chủ không còn phải chờ Turso mỗi 30 giây.
- **`content-visibility: auto` (`cv-auto`)** chỉ cho các khối CHỮ nằm dưới màn hình đầu: Hướng dẫn, Giải thích, Lưu ý. Khối có nút / link (FAQ, Liên quan) thì không, vì Lighthouse đo vùng bấm của nội dung bị bỏ qua là 0 và báo lỗi `target-size` giả.

## Considered Options

- `experimental.inlineCss`: đã thử. HTML phình từ 70 KB lên 870 KB, vì CSS bị nhúng cả vào HTML lẫn payload RSC, và thẻ `<style>` không mang nonce nên bị CSP chặn. Đã loại.
- Để `<Link prefetch>` mặc định: mọi link trong màn hình đều thành một lần gọi function và ăn lượt rate limit trang (60 / phút / IP). Đã loại, thay bằng tải trước theo ý định.
- ISR / HTML tĩnh trên CDN: phải bỏ CSP nonce, tức hạ mức bảo mật. Đã loại.
