# Bàn tay quỷ là SVG có khớp, chạy bằng lò xo tự viết, không dùng ảnh và không dùng WebGL

Chủ dự án muốn bàn tay cầm nắm như tay thật, không phải một tấm ảnh trượt qua lại. Mỗi khớp (cổ tay, 4 ngón × 3 đốt, ngón cái 2 đốt) là một `<g rotate>` lồng nhau. Một vòng `requestAnimationFrame` mô phỏng lò xo rồi ghi thẳng `transform` vào DOM, không qua React, và tự dừng khi các khớp đứng yên. Đầu 4 móng khi cào (`RAKE_TIPS`) và lòng nắm tay (`FIST`) được tính bằng động học thuận từ chính các tư thế. Nhờ vậy vết cào trên lá luôn nằm đúng dưới từng móng, và khi đổi tư thế thì điểm đặt tay tự khớp theo. Lá Tarot được mở bằng cách xé mặt sau theo các vết cào, không lật xoay 3D (theo yêu cầu của chủ dự án). Cánh tay (`DemonArm`) cũng là SVG ghi thẳng `d` mỗi khung hình: đường cong bậc 3 từ vai ngoài mép tới cổ tay, cộng sóng uốn, tô bóng bằng 10 dải màu lồng nhau thay vì filter, để 10 tay chạy cùng lúc vẫn nhẹ. Máu dùng filter SVG (gooey + `feSpecularLighting`) nhưng giới hạn vùng lọc trong khung một lá, và chảy theo trọng lực (`lib/blood-plan.js`), không bắn hạt.

## Considered Options

- Ảnh `hand.webp` (cách cũ): không co duỗi ngón được.
- WebGL / three.js: từng gây khoảng 6 giây Total Blocking Time trên Lighthouse di động. Site cấm hiệu ứng nặng.
- framer-motion cho từng khớp: 15 giá trị animate cho mỗi bàn tay, mỗi khung hình đều đi qua scheduler của thư viện. Lò xo tự viết nhẹ hơn và cho cảm giác quán tính, hơi vượt rồi mới dừng.
