# Bàn tay quỷ là SVG có khớp, chạy bằng lò xo tự viết, không dùng ảnh và không dùng WebGL

Chủ dự án muốn bàn tay cầm nắm như tay thật, không phải một tấm ảnh trượt qua lại. Mỗi khớp (cổ tay, 4 ngón × 3 đốt, ngón cái 2 đốt) là một `<g rotate>` lồng nhau. Một vòng `requestAnimationFrame` mô phỏng lò xo rồi ghi thẳng `transform` vào DOM, không qua React, và tự dừng khi các khớp đứng yên. Điểm nhón (`GRAB`) và lòng nắm tay (`FIST`) được tính bằng động học thuận từ chính các tư thế. Nhờ vậy khi đổi tư thế, điểm đặt tay trên lá bài tự khớp theo.

## Considered Options

- Ảnh `hand.webp` (cách cũ): không co duỗi ngón được.
- WebGL / three.js: từng gây khoảng 6 giây Total Blocking Time trên Lighthouse di động. Site cấm hiệu ứng nặng.
- framer-motion cho từng khớp: 15 giá trị animate cho mỗi bàn tay, mỗi khung hình đều đi qua scheduler của thư viện. Lò xo tự viết nhẹ hơn và cho cảm giác quán tính, hơi vượt rồi mới dừng.
