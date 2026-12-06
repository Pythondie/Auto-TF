# Auto-TF

Bàn làm việc trên trình duyệt (các ứng dụng chạy dạng cửa sổ) xoay quanh Điện thoại ảo, có thêm Rạp phim, Huyền học và gói VIP.

## Người dùng và quyền

**Khách**:
Người dùng chưa đăng nhập, được nhận diện bằng cookie thiết bị.
_Avoid_: guest user, người lạ

**Thành viên**:
Người đã đăng nhập bằng Telegram nhưng chưa có **VIP** còn hạn.
_Avoid_: user thường, tài khoản free

**VIP**:
Gói trả phí có thời hạn, mở các giới hạn của **Khách** và **Thành viên** (ví dụ **Lượt AI** không giới hạn).
_Avoid_: premium, pro

**Admin**:
Chủ site, đăng nhập bằng OTP Telegram. Có mọi quyền của **VIP**.

## Ứng dụng

**Điện thoại ảo**:
Ứng dụng chủ lực: điện thoại chạy ngay trong trình duyệt, gồm cả máy Android thật chạy trên mây.
_Avoid_: Cloud Phone (chỉ dùng trong chữ tiếp thị), máy ảo

**Rạp phim**:
Ứng dụng xem phim và kênh, có phòng xem chung.
_Avoid_: Cinema (chỉ là tên route)

**Huyền học**:
Ứng dụng gom **Tử vi**, **Tarot** và **Kinh Dịch** trong các tab.
_Avoid_: bói toán

## Huyền học

**Lượt AI**:
Một lần nhờ AI luận giải một **Lần trải bài** hoặc một **Quẻ**. **Tarot** và **Kinh Dịch** đếm lượt riêng, mỗi loại có hạn mức theo ngày (giờ Việt Nam).
_Avoid_: credit, token, quota (chỉ dùng trong code)

**Kiểu trải**:
Cách bày lá **Tarot**: số lá và tên từng vị trí (ví dụ "3 lá – Quá khứ · Hiện tại · Tương lai", Celtic Cross).
_Avoid_: spread (chỉ dùng trong code), layout

**Lần trải bài**:
Một lần rút bài theo một **Kiểu trải**: các lá, chiều xuôi / ngược của từng lá, và câu hỏi.
_Avoid_: reading (chỉ dùng trong code), lượt rút

**Lá Ẩn Chính** / **Lá Ẩn Phụ**:
22 lá Major Arcana / 56 lá Minor Arcana của bộ Rider–Waite–Smith.

**Quẻ**:
Kết quả một lần gieo **Kinh Dịch**: 6 **Hào** tính từ dưới lên, mỗi hào lấy từ một lần tung 3 đồng xu.
_Avoid_: cast (chỉ dùng trong code)

**Hào động**:
**Hào** lão âm (6) hoặc lão dương (9). Hào này đổi dấu để tạo **Quẻ biến**.

**Quẻ chủ** / **Quẻ biến** / **Quẻ hỗ**:
Quẻ gieo được / quẻ sau khi đổi các **Hào động** / quẻ dựng từ hào 2 đến hào 5 của **Quẻ chủ** (diễn biến bên trong).

**Bàn tay quỷ**:
Bàn tay có khớp xuất hiện trên sân khấu, làm thay người dùng: cào rách mặt sau lá **Tarot** cho lộ mặt bài, và vơ xu, lắc, tung xu **Kinh Dịch**. Ở Tarot là cả bầy: mỗi lá một **Cánh tay quỷ** riêng (tối đa 10, điện thoại 5), cùng lúc.
_Avoid_: hand image, con trỏ

**Cánh tay quỷ**:
Cánh tay dài nhiều khớp xương nối vào **Bàn tay quỷ**, chui ra từ mép sân khấu (trên, dưới, trái, phải, xiên từ góc) và uốn éo. Hướng chui ra quyết định hướng vết cào: tay từ trên/dưới cào dọc, tay từ trái/phải cào ngang. Ở **Kinh Dịch** có một cánh tay chui từ mép trên hoặc xiên từ hai bên, cong xuống để bàn tay chĩa vào mâm xu.

**Lửa đốt bài**:
Sau khi **Bàn tay quỷ** giật rách mặt sau lá **Tarot**, hai dải mép còn dính lại trên lá bị lửa bén từ chỗ rách và cháy rụi: lửa leo lên nhanh, liếm xuống chậm, để lại than đen, tàn lửa, khói và tro rồi lộ hẳn mặt bài. Mô phỏng trong `lib/burn-field.js` và `lib/burn-render.js`.
_Avoid_: hiệu ứng lửa CSS, sprite lửa

**Mâm xu**:
Mâm gỗ tròn của **Kinh Dịch**, nơi 3 đồng xu rơi xuống, nảy, va vào nhau, lăn rồi nằm yên. Đây là mô phỏng vật rắn 3D tất định trong `lib/coin-physics.js`, kèm tiếng xu va đập được tổng hợp theo vật lý. Mặt xu hiện ra luôn khớp với quẻ đã gieo.
_Avoid_: animation xu, xu xoay CSS

**Vật lý chạm**:
Lá **Tarot** phản ứng với móng của **Bàn tay quỷ** như vật thật trên vải: bị ấn thì lún và nghiêng, bị cào thì giật từng nhịp theo ma sát tĩnh rồi trượt, và kéo lệch tâm thì xoay (`lib/card-contact.js`). Trên toàn site, nút lún xuống theo áp lực ngón tay và nảy lại bằng lò xo (`_lib/pressPhysics.js`).
_Avoid_: active:scale, whileTap

**Pha trò**:
Chế độ AI chèn từ lóng và meme đang hot của giới trẻ vào lời luận giải. Mặc định bật.
