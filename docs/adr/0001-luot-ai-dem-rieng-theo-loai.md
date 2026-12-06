# Lượt AI của Tarot và Kinh Dịch đếm riêng, khoá Tarot giữ nguyên dạng cũ

Mỗi loại Huyền học có hạn mức Lượt AI riêng (3 lượt mỗi ngày cho Khách và Thành viên). Bộ đếm Kinh Dịch có tiền tố `kd:`. Bộ đếm Tarot thì **không** có tiền tố: khi tách lượt, những người đã dùng Tarot trong ngày giữ nguyên số lượt đã tiêu, không được cấp thêm 3 lượt. Cả hai loại dùng chung một route `/api/tarot` (`kind: "iching"`) để dùng chung chống spam, hạn mức, cookie thiết bị và hoàn lượt khi AI lỗi. Phần khác nhau giữa hai loại nằm trong `web/lib/reading-kind.js`.

## Considered Options

- Gắn tiền tố cho cả hai loại (`tarot:`): gọn hơn, nhưng mọi bộ đếm Tarot đang chạy sẽ bị reset giữa ngày.
- Dùng chung một hạn mức cho cả hai: chủ dự án đã bác bỏ (cần "lượt riêng").
- Mỗi loại một route riêng: phải lặp lại phần chống spam, hạn mức và hoàn lượt.
