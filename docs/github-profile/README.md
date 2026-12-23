# GitHub profile "made of squares"

README cho trang cá nhân GitHub (`github.com/Pythondie`): mọi thẻ đều là SVG động dựng từ ô vuông như biểu đồ đóng góp. Thẻ được **web diejj vẽ trực tiếp** với số liệu GitHub thật, nên không cần Actions commit ảnh mỗi ngày.

| Thẻ | URL (`-light` / `-dark`) | Nội dung |
| --- | --- | --- |
| Header | `/gh-card/header-dark.svg` | Ảnh mặt 40×40 ô + tên `TRONGDAI` bằng font 5×7, vệt sáng quét qua |
| About | `/gh-card/about-dark.svg` | `git log --graph`, mỗi dòng giới thiệu là 1 commit |
| Stack | `/gh-card/stack-dark.svg` | 16 ô công cụ có logo, lật vào lần lượt |
| Stats | `/gh-card/stats-dark.svg` | commit (12 tháng), PR, issue, sao, repo = tháp khối (thang log) |
| Languages | `/gh-card/languages-dark.svg` | 10×10 ô, mỗi ô 1% mã nguồn |
| Streak | `/gh-card/streak-dark.svg` | Biểu đồ 1 năm, chuỗi dài nhất sáng lên từng ngày |
| Projects | `/gh-card/projects-dark.svg`, `project-1..4` | 4 thẻ dẫn tới từng dự án |
| Links | `/gh-card/link-1..4-dark.svg` | GitHub, Website, Telegram, Donate |
| Footer | `/gh-card/footer-dark.svg` | `git push origin main` → thanh ô vuông → `Everything up-to-date` |

- Xem trước sáng + tối: **https://diejj.vercel.app/gh-card**
- README để dán: **https://diejj.vercel.app/gh-card/README.md** (bản sao: [`README.profile.md`](README.profile.md))

## Đưa lên trang cá nhân (1 lần)

1. Trên GitHub tạo repo **`Pythondie/Pythondie`** (đúng tên tài khoản), **Public**, tích *Add a README file*.
2. Mở `README.md` của repo đó → ✏️ Edit → dán toàn bộ nội dung `/gh-card/README.md` → Commit.
3. Mở `github.com/Pythondie`. Ảnh có thể mất vài phút mới hiện (GitHub camo cache).

Không cần workflow trong repo profile: số liệu tự cập nhật (cache dữ liệu 6 giờ, CDN 4 giờ).

## Sửa nội dung

- **Chữ / stack / dự án / liên kết:** `web/lib/gh-profile/config.json` → PR → merge, thẻ tự vẽ lại. Đổi số dự án / liên kết thì dán lại README.
- **Ảnh mặt / logo stack mới / ký tự mới:** đặt ảnh rõ mặt, nền trơn sáng tại `tools/gh-profile/avatar.jpg` (**không commit**, đã ignore), rồi:
  ```bash
  cd tools/gh-profile && npm ci && npm run build -- /duong/dan/anh.jpg
  ```
  Script tính lưới 40×40, cắt font JetBrains Mono (base64 woff2, tách latin / tiếng Việt) và lấy logo simple-icons vào `web/lib/gh-profile/assets.generated.json`. Mặt chưa rõ → đặt `"avatarCrop": { "left": 0.2, "top": 0.05, "size": 0.6 }` (tỉ lệ cạnh ngắn, cắt từ tóc tới cằm) rồi chạy lại.
- Chưa có ảnh thì header vẽ hình người mẫu, gắn nhãn **Sample photo**.
- Nền ảnh lộn xộn hoặc gần màu da (tường, gối) thì đặt `"avatarMask": "ellipse"`: giữ hình oval quanh đầu thay vì loang màu từ viền. - Ảnh hoạt hình, nền lộn xộn: dùng `"avatarMask": { "keep": "#D6A29D", "tol": 55, "light": true }` để giữ chủ thể theo màu (màu da Loopy, cộng thêm ô rất sáng như tai trắng). Mắt, mũi, miệng nằm bên trong được lấp lại, chỉ giữ mảng liền lớn nhất.
- `"avatarErase": [[x0, y0, x1, y1], …]` (toạ độ ô 0–39) xoá vùng thành nền. Ảnh Loopy bị cắt mất đỉnh đầu, nên t khoét phần giữa hai tai để tai nổi thành 2 cục tròn.
- `avatarCrop.top` / `left` âm sẽ thêm lề để đưa chủ thể vào giữa. Ảnh hiện tại: `{ left: 0.1417, top: -0.0538, size: 0.858 }`.
- Ảnh hoạt hình, mảng màu phẳng: thêm `"avatarLevels": "linear"` để chia đều 7 mức sáng. Mặc định cân bằng histogram sẽ khuếch đại nhiễu trên mảng màu phẳng.

## Kỹ thuật

- README GitHub không chạy JavaScript, nên mỗi thẻ là 1 SVG chỉ dùng **CSS keyframes** bên trong, font nhúng base64 và không gọi file ngoài. Thẻ không biết lúc nào được cuộn tới, nên lặp lại mỗi 12 giây: dựng (~3–4 s), giữ, xoá, dựng lại. `prefers-reduced-motion` thì đứng yên ở trạng thái hoàn chỉnh.
- Số liệu: GraphQL `user(login)` với `GH_PROFILE_TOKEN` (tuỳ chọn) hoặc `GH_PAT` sẵn có, chỉ đọc dữ liệu **công khai**. Lỗi hoặc thiếu token thì dùng số mẫu, gắn nhãn **Sample data** (không bao giờ bịa số thật). Muốn tính cả đóng góp riêng tư: vào trang cá nhân → *Contribution settings* → bật private contributions.
- `/gh-card/*` nằm ngoài middleware (camo của GitHub tải ảnh phía server). Route tự đặt CSP `default-src 'none'; style-src 'unsafe-inline'; font-src data:`, `Cross-Origin-Resource-Policy: cross-origin`, `noindex`.
- Code: `web/lib/gh-profile/{data,render,server}.ts`, `web/app/gh-card/`. Test: `web/tests/gh-profile.test.mjs`.
- Màu (sáng / tối) theo prompt gốc: nền `#FBF3EC` / `#140A0B`, ô `#F1E2DD→#9A0B10` / `#24100F→#FF5A5E`. Đổi màu: sửa `PALETTE` trong `render.ts`.
