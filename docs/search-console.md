# Google Search Console và ưu đãi tài chính (AccessTrade)

## 1. Xác minh Google Search Console

> **Đã xác minh bằng tệp HTML:** `web/public/google7dfbb093f956d3f9.html`. **Không được xoá tệp này**, xoá là mất quyền sở hữu trên Search Console. Bước smoke test của workflow Deploy kiểm tra tệp sau mỗi lần deploy. Cách dùng thẻ HTML dưới đây chỉ là phương án dự phòng.

Web chạy trên `diejj.vercel.app`, không có quyền sửa DNS nên **không dùng được loại "Miền" (Domain)**. Dùng loại **"Tiền tố URL"** và xác minh bằng **thẻ HTML**.

1. Vào <https://search.google.com/search-console> → **Thêm tài sản** → chọn **Tiền tố URL** → nhập `https://diejj.vercel.app/` → **Tiếp tục**.
2. Ở mục **Thẻ HTML**, Google cho một dòng kiểu:
   `<meta name="google-site-verification" content="AbC123...xyz" />`
   Chỉ cần phần trong `content="..."`. Dán nguyên dòng cũng được, web tự lấy phần cần thiết.
3. Đặt giá trị đó vào biến **`GOOGLE_SITE_VERIFICATION`**, chọn MỘT trong hai cách:
   - **GitHub (khuyên dùng):** repo → Settings → Secrets and variables → Actions → tab **Variables** → New repository variable → tên `GOOGLE_SITE_VERIFICATION`. Lần deploy sau (push lên main hoặc chạy lại workflow Deploy) sẽ tự đưa sang Vercel.
   - **Vercel:** Project → Settings → Environment Variables → `GOOGLE_SITE_VERIFICATION` (Production) → Redeploy.
4. Đợi deploy xong, quay lại Search Console bấm **Xác minh**. Không cần xoá biến sau khi xác minh: Google kiểm tra lại định kỳ.

Kiểm tra: mở mã nguồn trang chủ (Ctrl+U) và tìm `google-site-verification`.

### Sau khi xác minh
- **Sơ đồ trang web (Sitemaps)** → nhập `sitemap.xml` → Gửi. Sitemap gộp các sitemap con: trang tĩnh, công cụ, giá vàng, tỷ giá, lãi suất.
- **Kiểm tra URL**: dán `https://diejj.vercel.app/gia-vang` → **Yêu cầu lập chỉ mục**. Làm tương tự với `/ty-gia` và vài trang con quan trọng (mỗi ngày Google giới hạn số lần yêu cầu).
- Sau 1–4 tuần xem **Hiệu suất**: số lượt hiển thị, lượt nhấp, từ khoá và trang nào đang lên. Trang nào nhiều lượt nhấp nhất thì ưu tiên gắn ưu đãi phù hợp.

### Bing (tuỳ chọn)
Vào <https://www.bing.com/webmasters>, chọn **Nhập từ Google Search Console**: nhanh nhất, không cần thẻ. Nếu muốn dùng thẻ thì đặt biến `BING_SITE_VERIFICATION` (phần `content` của thẻ `msvalidate.01`).

## 2. Ưu đãi tài chính (AccessTrade)

Khối **"Ưu đãi tài chính"** tự hiện trên `/gia-vang`, `/ty-gia`, các công cụ cụm Tài chính, `/lai-suat` và mọi trang con giá vàng, tỷ giá, lãi suất **khi có ít nhất 1 ưu đãi**. Chưa có thì không hiện gì: web không bao giờ tự bịa ưu đãi.

1. Đăng ký publisher tại AccessTrade Việt Nam (miễn phí), khai báo website `https://diejj.vercel.app`.
2. Chọn chiến dịch tài chính (mở tài khoản ngân hàng, thẻ tín dụng, tài khoản chứng khoán…), **đọc kỹ quy định của chiến dịch** (nguồn traffic được phép, nội dung cấm…), rồi tạo link.
3. Trên web: đăng nhập admin → **Quản lý Affiliate (Shopee · tài chính)** → **Danh mục: Tài chính**.
   - **Link affiliate:** nhận `https://shorten.asia/…` và `https://go.isclix.com/deep_link/…`. Mạng khác thì thêm tên miền vào biến `AFFILIATE_LINK_HOSTS`.
   - **Tên:** ví dụ "Mở tài khoản <tên ngân hàng> online".
   - **Giá / khuyến mãi:** dòng nổi bật, chỉ ghi đúng ưu đãi chiến dịch công bố.
   - **Mô tả:** điều kiện ngắn gọn.
4. Mỗi trang hiện tối đa 3 ưu đãi theo thứ tự sắp xếp. Tắt hoặc xoá ưu đãi thì trang cập nhật trong khoảng 30 giây.

Ghi chú:
- Link mở ở tab mới, có `rel="sponsored nofollow"` theo hướng dẫn của Google cho liên kết trả tiền, kèm nhãn **"Liên kết tiếp thị"** và dòng giải thích.
- Một số trình chặn quảng cáo chặn tên miền `go.isclix.com`, nên ưu tiên link rút gọn `shorten.asia`.
- Ưu đãi tài chính **không** hiện trong Góc Deal (Shopee) và không tính vào số deal của Góc Deal.
