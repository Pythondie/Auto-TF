# Va chạm và chạm tay là mô phỏng vật lý tất định chạy bằng JS thuần, không dùng tween, thư viện vật lý hay WebGL

Chủ dự án muốn hành vi chạm thật nhất có thể, cả ở hiệu ứng lẫn ở thao tác của người dùng. `lib/coin-physics.js` mô phỏng trước 3 đồng xu **Kinh Dịch** như vật rắn 3D: va chạm có hệ số nảy và ma sát Coulomb, solver PGS bước 1/480 s, dừng khi xu nằm yên. Kết quả là các khung hình được phát lại ở 120 fps cùng các sự kiện va đập để tổng hợp âm thanh kim loại theo mode rung (`_lib/impactAudio.js`), không cần file âm thanh. Cùng một seed luôn cho cùng một lần tung, và mặt xu hiện ra bám theo quẻ đã gieo. `lib/card-contact.js` coi lá **Tarot** là vật rắn phẳng trên vải. Móng ấn xuống làm tăng tải và ma sát ở đầu móng. Lá chỉ trượt khi lực kéo vượt ngưỡng ma sát tĩnh (stick/slip), và kéo lệch tâm áp lực thì lá xoay. Ở các thao tác khác trên site, `_lib/pressPhysics.js` thay `active:scale` bằng lò xo bậc 2 có độ lún theo áp lực ngón tay và rung haptic, còn cửa sổ được kéo có quán tính và mép cao su.

## Considered Options

- Tween hoặc keyframe (framer `animate`): đường đi giống nhau mỗi lần, không có va chạm thật, và đây chính là cảm giác "giả trân" chủ dự án đã chê.
- Thư viện vật lý (cannon-es, rapier WASM): nặng thêm hàng trăm KB, không tất định giữa các máy, quá thừa cho 3 đồng xu và 1 lá bài.
- Mô phỏng mỗi khung hình trên luồng chính: dễ rớt khung khi có nhiều cánh tay, nên xu được tính trước (khoảng 5 ms) rồi chỉ phát lại.
