# Auto-TF

Trang web đa tiện ích mang tên **Website của Trọng Đại**: bàn làm việc trên trình duyệt, mỗi tiện ích là một cửa sổ (Huyền học, AI Viết, Ghi chú, Tiện ích, Rạp phim, Điện thoại ảo…), kèm gói VIP. Không có tính năng nào là trung tâm.

**Website của Trọng Đại**:
Tên hiển thị của site (`SITE_NAME` trong `lib/seo.js`). Tiền tố lưu trữ `tocvinhuni:` và các thẻ `app: "tocvinhuni"` là định danh nội bộ cũ, giữ nguyên để không mất dữ liệu.
Tên ngắn (manifest, câu văn): **Trọng Đại**.
_Avoid_: Tộc vinhuni, Nguyễn Trọng Đại (tên cũ)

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
Một ứng dụng trong số các tiện ích: điện thoại chạy ngay trong trình duyệt, gồm cả máy Android thật chạy trên mây (VIP).
_Avoid_: Cloud Phone (chỉ dùng trong chữ tiếp thị), máy ảo

**Rạp phim**:
Ứng dụng xem phim và kênh, có phòng xem chung.
_Avoid_: Cinema (chỉ là tên route)

**Huyền học**:
Ứng dụng gom **Tử vi**, **Tarot**, **Kinh Dịch**, **Ngày tốt**, **Hợp tuổi**, **Giải mộng** và **Nhật ký** trong các tab.
_Avoid_: bói toán

**Ghi chú**:
Ứng dụng ghi chú và việc cần làm. Việc cần làm dùng chung danh sách với Pomodoro; "Tập trung" mở Pomodoro với việc đó.
_Avoid_: notes app, todo app

**AI Viết**:
Ứng dụng viết caption, tóm tắt, dịch và viết lại văn bản bằng AI. Có **Lượt AI** riêng (10 lượt mỗi ngày cho **Khách** và **Thành viên**).
_Avoid_: AI writer, trợ lý viết

**Tiện ích**:
Ứng dụng xem giá vàng (SJC, PNJ, thế giới), tỷ giá ngoại tệ và đổi đơn vị (gồm lượng, chỉ, sào, mẫu).
_Avoid_: tools, công cụ

## Huyền học

**Lượt AI**:
Một lần nhờ AI luận giải một **Lần trải bài**, một **Quẻ**, một giấc mơ, một cặp **Hợp tuổi**, một ngày (**Ngày tốt**) hoặc một lần **AI Viết**. Mỗi loại đếm lượt riêng, có hạn mức theo ngày (giờ Việt Nam).
_Avoid_: credit, token, quota (chỉ dùng trong code)

**Ngày tốt**:
Tab xem lịch vạn sự: hoàng đạo / hắc đạo, trực, nhị thập bát tú, giờ hoàng đạo, hướng xuất hành, **Tuổi xung ngày**, và tìm ngày tốt cho từng việc (cưới hỏi, khai trương, động thổ, xuất hành, cắt tóc…). Tính trong `lib/ngay-tot.js`.
_Avoid_: xem ngày (chỉ là nhãn nút), lucky day

**Tuổi xung ngày**:
Các tuổi (can chi) kỵ một ngày: chi lục xung với chi ngày, can tứ xung với can ngày, chỉ giữ tuổi có nạp âm khắc với nạp âm ngày.

**Hợp tuổi**:
Tab chấm hai người theo 5 tiêu chí (mệnh nạp âm, thiên can, địa chi, cung phi, thiên mệnh), mỗi tiêu chí 0–2 điểm, tổng 10. Có thêm Kim Lâu, Tam Tai, Hoang Ốc để chọn năm cưới (`lib/hop-tuoi.js`).
_Avoid_: tình yêu, couple test

**Giải mộng**:
Tab giải giấc mơ: từ điển biểu tượng ngoại tuyến (`lib/dream-dict.js`) kèm AI giải theo dân gian và tâm lý học. Không bao giờ đưa con số hay số đề.
_Avoid_: số đề, giải mã giấc mơ

**Nhật ký**:
Tab gom mọi lần rút **Tarot**, gieo **Quẻ**, giải mộng, **Hợp tuổi**, **Ngày tốt** (lưu trên máy), có đánh dấu sao và ghi chú.
_Avoid_: lịch sử (chỉ dùng trong từng tab)

**Quẻ sáng**:
Một lá **Tarot** của ngày kèm tóm tắt **Ngày tốt**, cùng kết quả trên trình duyệt và trong thông báo đẩy lúc 07:00 (`lib/morning.js`, `lib/push.js`).
_Avoid_: daily card, bài hằng ngày

**Ảnh story**:
Ảnh dọc 9:16 vẽ trên máy (canvas) từ kết quả **Tarot**, **Quẻ**, **Hợp tuổi**, giấc mơ hoặc **Quẻ sáng**, có logo site, để tải về hoặc chia sẻ.
_Avoid_: share card, thumbnail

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
