# Lưu trữ lịch sử – ước tính 1 năm (spec v5 Phase 2.7)

**DB: Turso (libSQL = SQLite), gói Free.** Đây là biến thể SQLite mà spec 2.1 cho phép.

Gói Free có 100 DB, 5 GB lưu trữ, 500 triệu dòng đọc/tháng và 10 triệu dòng ghi/tháng. Vượt bất kỳ chỉ số nào thì **DB bị chặn chứ không tính tiền** (gói Free không cần thẻ).

Theo trang turso.tech/pricing, xem 10/2026: chỉ mục cũng tính vào số dòng ghi.

## Bảng

```sql
data_snapshot (id INTEGER PK, resource TEXT, item_key TEXT, payload TEXT /* JSON */, value_num REAL, unit TEXT,
               captured_at TEXT /* ISO UTC */, captured_day TEXT /* YYYY-MM-DD giờ VN, tính ở code */)
UNIQUE (resource, item_key, captured_day)        -- 1 dòng / mục / ngày (spec 2.2)
INDEX  (resource, item_key, captured_at DESC)    -- tra cứu chuỗi (spec 2.2)
INDEX  (resource, captured_at)                   -- last-good: bản mới nhất, đọc ~1 lần chụp thay vì quét cả resource
```

Kích thước đo thật trên dữ liệu mẫu: dữ liệu khoảng **215–250 B/dòng**. Cộng 3 chỉ mục thì **khoảng 0,45 KB/dòng**. Bên dưới làm tròn lên **0,5 KB** như spec.

## Ước tính 1 năm

| | Công thức | Kết quả |
|---|---|---|
| Số mục | vàng 8 + ngoại tệ 23 + lãi suất 36 | **67** |
| Dòng do cron tạo / năm | 67 × 365 | 24.455 |
| Dòng backfill (365 ngày) | (7 PNJ + 20 VCB) × 365 | 9.855 |
| **Tổng dòng năm đầu** | | **≈ 34.310** |
| **Dung lượng** | 34.310 × 0,5 KB | **≈ 17 MB = 0,34 % của 5 GB** |
| Dòng ghi / tháng (cron) | 8 lượt/ngày (mỗi 3 giờ) × 67 upsert × 30 ngày × 4 (bảng + 3 chỉ mục) | ≈ 64.000 = **0,64 % của 10 triệu** (nếu public và chạy `*/30`: 386.000 = 3,9 %) |
| Dòng ghi backfill (1 lần) | 9.855 × 4 | ≈ 39.000 |
| Dòng đọc / tháng (history) | ≤ 67 mục × 24 lần/ngày (cache 1 giờ) × 30 × ≤ 365 dòng, trường hợp xấu nhất mọi mục đều được xem mỗi giờ | ≤ 17,6 triệu = **≤ 3,5 % của 500 triệu** |
| Dòng đọc last-good | Chỉ khi nguồn lỗi; ≤ 1 lần/10 phút/resource/instance × ~40 dòng | không đáng kể |

**Kết luận:**
- Sau 10 năm ở nhịp này, dữ liệu vẫn chỉ khoảng 170 MB, tức 3,4 % hạn mức lưu trữ.
- Số dòng ghi dưới 4 % hạn mức tháng, nên **không bao giờ cần trả phí**.
- Nếu Turso đổi chính sách:
  - bảng không phụ thuộc tính năng riêng của Turso (SQL thuần, SQLite);
  - xuất bằng `turso db shell <db> .dump`;
  - spec 2.1 cho phép chuyển sang D1 hoặc Supabase (câu `ON CONFLICT … DO UPDATE` chạy nguyên văn trên Postgres).

## Vì sao Turso thay vì Supabase (đã tự quyết)

- Turso **đã được cấu hình và đang chạy** cho website (vault, OTP, quote…): `TURSO_*` có sẵn trên Vercel và trong GitHub Secrets.
- SDK `@libsql/client` (bản web, HTTP thuần) đã là dependency, nên **0 dependency mới và 0 secret mới**.
- Supabase Free tạm dừng project sau 7 ngày không hoạt động, nên cần thêm cron giữ sống. Nó cũng cần thêm tài khoản và secret mới.
- Spec 2.2 có sẵn biến thể SQLite: `captured_day` được tính ở code (`vnDay()`, UTC+7, Việt Nam không có giờ mùa hè).
