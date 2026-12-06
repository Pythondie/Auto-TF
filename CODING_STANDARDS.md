# Coding standards

File này dùng khi review. Mục nào đã có kiểm tra tự động (ESLint, `tests/copy-guard.test.mjs`, `scripts/leak-scan.sh`, CI) thì không ghi lại ở đây. Ở đây chỉ còn những điểm cần người review tự đánh giá.

## Chữ trên giao diện

- Chữ hiển thị bằng tiếng Việt có dấu, giọng gần gũi. Comment trong code viết tiếng Việt không dấu, theo cách các file hiện có đang viết.
- Mỗi khối chỉ giữ nội dung chính. Không thêm dòng chú thích, trạng thái, nguồn hay gợi ý nhỏ bên dưới (kiểu "cập nhật … · nguồn …").
- Dùng từ trong `GLOSSARY.md` (Lượt AI, Kiểu trải, Quẻ chủ…), không đặt từ mới cho cùng một khái niệm.

## Giao diện

- Bảng màu chỉ có trắng và đen, kiểu kính lỏng (liquid glass), giữ Trái Đất làm một lựa chọn hình nền. Màu nhấn riêng chỉ dùng trong sân khấu Huyền học.
- Hiệu ứng chỉ dùng CSS, SVG và framer-motion. Không dùng WebGL hay canvas toàn màn hình (xem `docs/adr/0002-ban-tay-quy-svg-lo-xo.md`).
- Mọi chuyển động phải có nhánh `prefers-reduced-motion` (`useReducedMotion`): bỏ chuyển động và hiện kết quả ngay.
- Animation chạy bằng `requestAnimationFrame` phải tự dừng khi xong, và phải dừng khi người dùng huỷ giữa chừng (Gieo lại, rút mới, đóng cửa sổ).

## Server

- Hạn mức, quyền VIP và giá do server quyết định. Client chỉ hiển thị số liệu server trả về.
- Module dùng secret hoặc chứa prompt AI phải `import "server-only"`.
- Route chỉ điều phối. Phần khác nhau theo loại (ví dụ Tarot hay Kinh Dịch) nằm trong một module ở `lib/`, test được qua interface của module đó, không rải `if` trong route.
