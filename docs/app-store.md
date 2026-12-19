# Ứng dụng trên cửa hàng (Microsoft Store, Google Play)

Hiện có 2 app, cùng chạy trên website này:

| App | Gói Android | Mở trang | Hướng dẫn riêng |
|---|---|---|---|
| **Diejj134** (tiện ích hằng ngày) | `vn.diejj134.app` | `/?ch=store` | phần 1–3 bên dưới, nội dung đăng: `docs/store/listing.md` |
| **Tarot Ơi** (bói bài Tarot) | `vn.diejj134.tarot` | `/tarot?ch=tarot` | phần 4, nội dung đăng: `docs/store/tarot-oi.md` |

## Diejj134

Bản ứng dụng **chính là website** mở ở chế độ "bản cửa hàng" (`/?ch=store`). Trong app, những phần cửa hàng không cho phép sẽ tự ẩn (xem `web/lib/store-channel.js`):

| Ẩn trong app | Lý do |
|---|---|
| TikTok · Instagram, Xu hướng, Ẩn danh, Tải về (APK, tiện ích) | Xem / tải nội dung của nền tảng khác trái điều khoản của họ |
| Rạp phim (IPTV), Trạm Game, Điện thoại ảo | Bản quyền nội dung; game ở VN cần giấy phép G1–G4; Cloud Android |
| Chat AI, AI Viết, nút "Luận giải bằng AI", Lời sấm (AI) | Google Play bắt buộc có nút báo cáo nội dung AI ngay trong app (đã có ở Tarot Ơi; bản Diejj134 vẫn ẩn AI) |
| Quyên góp, Tài khoản, Kho dữ liệu | Thanh toán ngoài Google Play; có tài khoản thì bắt buộc có chức năng xoá tài khoản |
| Hộp "Ưu đãi tài chính" | Chính sách dịch vụ tài chính (vay, thẻ tín dụng) |

Website thường **không đổi gì**. Chế độ app chỉ bật khi mở từ app (đánh dấu theo phiên, không dùng cookie).

## 1. Microsoft Store (0 đồng)

1. Vào **storedeveloper.microsoft.com**, chọn **Get started for free**, rồi chọn **Individual developer**. Đăng nhập tài khoản Microsoft và xác minh bằng CCCD + ảnh selfie.
2. Vào **Partner Center**, chọn **Apps and games**, bấm **New product**, chọn **MSIX or PWA app**. Đặt tên `Diejj134` (có thể đặt tên khác nếu đã có người dùng).
3. Mở mục **Product identity** và ghi lại 3 dòng: **Package/Identity/Name**, **Package/Identity/Publisher**, **Package/Properties/PublisherDisplayName**.
4. Vào **pwabuilder.com**, dán `https://diejj.vercel.app/ung-dung` rồi bấm **Start**. Trang này trỏ tới manifest riêng của bản app.
5. Bấm **Package for stores**, chọn **Windows**, rồi điền 3 dòng ở bước 3. Bấm **Download** để tải về file `.msixbundle`.
6. Quay lại Partner Center và mở **Submission**:
   - **Packages**: tải file `.msixbundle` lên.
   - **Store listings**: chọn **Vietnamese** và dán nội dung trong `docs/store/listing.md`. Ảnh lấy từ workflow **Store assets** (`desktop-*.png`).
   - **Properties**: danh mục **Utilities & tools**, URL chính sách quyền riêng tư `https://diejj.vercel.app/chinh-sach-bao-mat`.
   - **Age ratings**: trả lời bảng câu hỏi (không có nội dung người dùng tạo, không có chat, không mua bán).
   - **Pricing**: **Free**.
7. Bấm **Submit**. Microsoft thường duyệt trong vài ngày.

## 2. Google Play (25 USD một lần, khi đã sẵn sàng)

1. **Lấy file app:** vào tab **Actions**, mở workflow **Android Store (Diejj134)**, bấm **Run workflow**, rồi tải Artifact `diejj134-store`. Trong đó có:
   - `diejj134.aab`: nộp lên Google Play.
   - `diejj134.apk`: cài thử trên điện thoại.
   - `tarot-oi.aab` / `tarot-oi.apk`: app Tarot Ơi (phần 4).
2. **Tạo tài khoản:** vào **play.google.com/console**, tạo tài khoản **Cá nhân**, trả 25 USD bằng thẻ Visa/Master đứng tên bạn, xác minh CCCD và điện thoại Android.
3. **Tạo app:** bấm **Tạo ứng dụng**, đặt tên `Diejj134`, ngôn ngữ mặc định **Tiếng Việt**, chọn **Ứng dụng**, **Miễn phí**.
4. **Thử nghiệm kín:** vào **Thử nghiệm** rồi chọn **Thử nghiệm kín**. Tạo bản phát hành, tải `diejj134.aab` lên và để Google quản lý khoá ký (Play App Signing).
5. Mở **Thiết lập → Tính toàn vẹn của ứng dụng → Ký ứng dụng**, chép dòng **SHA-256** của *khoá ký ứng dụng* rồi gửi cho mình. Mình sẽ thêm vào `web/public/.well-known/assetlinks.json` để app chạy toàn màn hình, không hiện thanh địa chỉ.
6. Mời **12–15 người** (dùng email Google của họ) vào thử nghiệm kín. Họ phải giữ app **14 ngày liên tục**.
7. Điền các mục khai báo:
   - **Chính sách quyền riêng tư:** `https://diejj.vercel.app/chinh-sach-bao-mat`.
   - **Quyền truy cập ứng dụng:** "Mọi chức năng đều dùng được, không cần đăng nhập".
   - **Quảng cáo:** "Không".
   - **An toàn dữ liệu:** app không yêu cầu tài khoản và không xin quyền. Ghi chú lưu trên máy. Kết nối được mã hoá.
   - **Phân loại nội dung:** trả lời bảng câu hỏi (có Tarot / tử vi mang tính giải trí).
   - **Đối tượng mục tiêu:** 18+ (tránh chính sách dành cho trẻ em).
   - **Ứng dụng tài chính:** "Ứng dụng của tôi không cung cấp dịch vụ tài chính". App chỉ hiển thị giá và lãi suất tham khảo.
8. Hết 14 ngày, bấm **Đăng ký quyền truy cập bản phát hành công khai** (thường duyệt trong vòng 7 ngày).

**Nộp bản mới:** tăng `versionCode` (+1) và `versionName` **của đúng app đó** (khối `hub` hoặc `tarot` trong `productFlavors`, file `android-store/app/build.gradle`), chạy lại workflow, rồi tải `.aab` mới lên.

**Giữ nguyên mãi mãi:** tên gói `vn.diejj134.app` và secret `APK_SIGNING_SEED`. Upload key được sinh từ seed này, khác hẳn khoá của APK Ẩn danh.

## 3. Ảnh cho trang cửa hàng

Vào tab **Actions**, mở workflow **Store assets (Diejj134)**, bấm **Run workflow**, chọn app (`diejj134` hoặc `tarot`), rồi tải Artifact `<app>-store-assets`. Ảnh được chụp từ site thật ở chế độ app, nên số liệu là thật.

| File | Dùng cho |
|---|---|
| `phone-*.png` (1080×1920) | Google Play: ảnh chụp điện thoại (cần 2–8 ảnh) |
| `desktop-*.png` (1920×1080) | Microsoft Store: ảnh chụp màn hình |
| `feature-graphic.png` (1024×500) | Google Play: hình ảnh nổi bật |
| `icon-512.png` | Google Play: biểu tượng ứng dụng |

### Khi PWABuilder báo "Failed to fetch"

Lỗi này nghĩa là máy chủ đóng gói Windows của PWABuilder đang hỏng hoặc đang khởi động, không phải lỗi của web. Trang pwabuilder.com bỏ cuộc ngay. Có thể đóng gói bằng workflow thay thế:

1. GitHub → **Actions** → **Microsoft Store package (PWABuilder)** → **Run workflow**.
2. Chọn app (`tarot` hoặc `diejj134`). Ô `app_name` điền **đúng y hệt** tên đã đặt chỗ trong Partner Center (ví dụ `TAROT: why so serious`), sai một ký tự là Partner Center từ chối gói. Điền 3 ô lấy từ Partner Center → app → **Product identity**:
   - `Package/Identity/Name`
   - `Package/Identity/Publisher` (dạng `CN=...`)
   - `Package/Properties/PublisherDisplayName`
   Để trống cả 3 ô thì ra **gói thử**: cài thử được trên Windows nhưng không nộp lên Store được.
3. Workflow tự thử lại mỗi phút, tối đa 30 phút (đổi được ở ô `wait_min`). Xong thì tải file zip ở **Artifacts** và nộp file `.msixbundle` trong đó lên Partner Center.
4. Mỗi lần nộp bản mới thì tăng ô `version` (ví dụ 1.0.1 → 1.0.2).

## 4. App Tarot Ơi

Tên, mô tả, từ khoá và lý do chọn tên: `docs/store/tarot-oi.md`.

**Microsoft Store (0 đồng):** làm như phần 1, nhưng:
- Ở bước 2, đặt tên `Tarot Ơi – Bói Bài Tình Yêu` (nếu đã có người dùng thì đặt `Tarot Ơi`).
- Ở bước 4, dán `https://diejj.vercel.app/tarot` vào PWABuilder. Trang này trỏ tới `/tarot.webmanifest`.
- Danh mục chọn **Entertainment**. Ảnh lấy từ workflow **Store assets** với app `tarot`.
- **Age ratings:** có nội dung do AI tạo (có nút báo cáo ngay trong app); không có bạo lực, không có chat giữa người dùng, không mua bán.

**Google Play:** làm như phần 2 với file `tarot-oi.aab`. Dùng chung tài khoản 25 USD, nhưng vẫn phải qua bước thử nghiệm kín (12 người trong 14 ngày) riêng cho app này. Những mục khai báo khác:
- **Danh mục:** Giải trí.
- **Nội dung do AI tạo:** "Có". Nút **Báo cáo nội dung** nằm ngay dưới mỗi lời luận giải của AI; báo cáo được gửi về Telegram của admin.
- **An toàn dữ liệu:**
  - *Nội dung khác do người dùng tạo* (câu hỏi gửi AI): có thu thập, **xử lý tạm thời**, không chia sẻ, dùng cho *Chức năng ứng dụng*.
  - *Mã thiết bị hoặc mã khác* (cookie ngẫu nhiên để đếm lượt AI mỗi ngày): có thu thập, dùng cho *Chức năng ứng dụng*.
  - Không thu thập vị trí, danh bạ hay ảnh. Dữ liệu được mã hoá khi truyền.
- **Khoá ký ứng dụng:** app Tarot Ơi có khoá ký Play riêng. Gửi mình SHA-256 của nó để mình thêm vào `assetlinks.json`.

Trong app Tarot Ơi:
- Chỉ mở được trang `/tarot`, Chính sách quyền riêng tư và Điều khoản; mọi đường dẫn khác bị ẩn hoặc chuyển về `/tarot`.
- Có AI luận giải, giới hạn lượt mỗi ngày như trên web, nhưng không có link Đăng ký tài khoản.
- Màn rút bài là bản nhẹ: không có cánh tay, vết cào hay máu như bản web, để hợp nhóm khách xem bói tình yêu và để được xếp hạng tuổi thấp.

## Kỹ thuật

- **Android:** `android-store/` là Trusted Web Activity, dùng thư viện `androidbrowserhelper` 2.8.0 của Google (Bubblewrap cũng dùng thư viện này). App không có code riêng và không xin quyền nào.
- **Nhiều app, một project:** mỗi app là một `productFlavor` (`hub`, `tarot`). Tài nguyên riêng (tên, địa chỉ khởi động, biểu tượng) nằm ở `android-store/app/src/<flavor>/res`. Thêm app mới: thêm flavor, thêm kênh trong `CHANNELS` (`web/lib/store-channel.js`) và thêm một dòng vào danh sách kiểm tra trong `android-store.yml`.
- **assetlinks.json:** hiện có SHA-256 của upload key (`FB:0A:7B:…:A6:5D`) cho cả 2 gói, nên file APK cài thử chạy toàn màn hình. Khi đã lên Google Play, phải thêm SHA-256 của *khoá ký ứng dụng* do Play cấp.
- **Workflow:** `.github/workflows/android-store.yml` build và ký upload key (`KEY_PURPOSE=play-upload` trong `android/tools/keygen.py`), rồi in SHA-256 upload key ra Summary.
- **Microsoft Store:** trang `/ung-dung` (noindex) trỏ tới `/store.webmanifest`, có `start_url /?ch=store` và các shortcut đều kèm `ch=store`.
- **Nhận biết chế độ app:** dựa vào `?ch=store` hoặc referrer `android-app://vn.diejj134.app`, lưu vào `sessionStorage`. Script trong `<head>` gắn `data-ch="store"` trước khi vẽ trang. CSS ẩn ngay từ khung hình đầu, còn `StoreGuard` chặn các lối vào còn sót. Hàm `api()` chặn mọi lệnh gọi AI.
