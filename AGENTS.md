# Auto-TF

Ứng dụng Next.js nằm trong `web/` (mọi lệnh `npm` chạy từ `web/`). Production: https://diejj.vercel.app, deploy bằng `.github/workflows/deploy.yml` khi merge vào `main`.

## Trước khi sửa

- Từ vựng miền: `GLOSSARY.md`. Quyết định đã chốt: `docs/adr/`.
- Khi review: `CODING_STANDARDS.md` (những yêu cầu chủ dự án đã chốt về giao diện, chữ và hiệu năng).
- Test chạy qua bộ nạp `web/tests/loader.mjs`: nó thay `lib/db.js`, `lib/fetcher.js`, `lib/server.js` bằng bản giả trong `web/tests/mocks/`. Chạy một file: `node --no-warnings --conditions=react-server --test --import ./tests/register.mjs tests/X.test.mjs`.
- `npm run build` cần biến môi trường giả: `GH_PAT=x TELEGRAM_BOT_TOKEN=x ADMIN_CHAT_ID=1`. Sau build, chạy `bash scripts/leak-scan.sh`. Thêm module chỉ chạy ở server mà có chuỗi đặc trưng (prompt AI, URL API) thì thêm mẫu tương ứng vào script đó.

## Agent skills

Các skill nằm trong `.agents/skills/` (`.claude/skills` trỏ vào đây).

### Issue tracker

Issue nằm trên GitHub Issues của `Pythondie/Auto-TF`, thao tác bằng `gh`. Xem `docs/agents/issue-tracker.md`.

### Triage labels

Dùng năm nhãn mặc định: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. Xem `docs/agents/triage-labels.md`.

### Domain docs

Một ngữ cảnh duy nhất: `GLOSSARY.md` và `docs/adr/` ở thư mục gốc. Xem `docs/agents/domain.md`.
