# GitHub Actions – chế độ tối đa (repo public, Task 46)

Repo đã **public** nên phút GitHub Actions trên runner `ubuntu-latest` **miễn phí, không giới hạn**. Mọi chỗ trước đây tiết kiệm phút (lọc đường dẫn, lịch thưa, cổng `ATF_TICK`) đều được nâng lên tối đa.

Nguyên tắc **không đổi**:

- action ghim mã commit 40 ký tự;
- `persist-credentials: false`;
- quyền token tối thiểu, quyền ghi chỉ cấp ở **job** cần;
- không chạy code PR với secret;
- check bắt buộc vẫn là **`verify`** và **`scan`**.

## Bảng thay đổi

| Workflow | Trước | Sau |
|---|---|---|
| `ci.yml` | push main chỉ khi `web/**` đổi; 1 job `verify` (Node 22) | push main **mọi lúc** + mọi PR + **chạy đêm** 02:40 VN. Thêm job **`compat`**: unit test + build trên **Node 24** (bắt buộc xanh) và **Node 26** (thử nghiệm, chỉ cảnh báo) |
| `automation.yml` (tick) | mỗi giờ, **chỉ khi** biến `ATF_TICK=1` | **mỗi 15 phút**, không điều kiện. Lịch hẹn chạy trễ tối đa ~15 phút, run lỗi được tự chạy lại nhanh hơn. Tick chỉ báo Telegram khi thật sự có việc |
| `snapshot.yml` | 3 giờ/lần | **mỗi giờ**. Làm nóng Monid vẫn 3 giờ/lần (giờ UTC chia hết cho 3) để không tốn thêm lượt Monid trả phí |
| `lighthouse.yml` | chỉ chạy tay | **hằng ngày** 08:15 VN đo production + **mọi PR đụng `web/`**: build PR và nhánh gốc trên cùng runner, đo xen kẽ A/B, có bảng chênh lệch. Cảnh báo (không chặn) khi Performance tụt > 5 điểm, hoặc A11y/BP/SEO giảm hay < 95 |
| `extension-e2e.yml` | chỉ khi tiện ích đổi | **mọi PR** + push main + **hằng ngày** |
| `codeql.yml` | hằng tuần, `security-extended` | **hằng ngày**, bộ mạnh nhất **`security-and-quality`** (gồm `security-extended` và thêm truy vấn chất lượng mã) |
| `scorecard.yml` | hằng tuần | **hằng ngày** |
| `security.yml` | secret scan, supply chain, workflow audit, dependency review (high) | + **hằng ngày** + **actionlint** 1.7.12 (kiểm SHA-256, có shellcheck) + **zizmor** 1.33.1 (pip `--require-hashes`, chế độ online, SARIF lên tab *Code scanning*, chặn mức medium trở lên) + **npm audit** `/web` (high) + `npm audit signatures`. Dependency review chặn từ mức **moderate** và cảnh báo khi Scorecard thư viện < 3 |
| **`uptime.yml`** (mới) | — | **mỗi 10 phút**: 8 kiểm tra nhẹ (trang chính, CSP, giá vàng có dòng nguồn, API vàng, robots, manifest, TLS còn > 14 ngày, cảnh báo > 3 giây). Mỗi mục thử lại 1 lần sau 15 giây. Lỗi → mở/bình luận issue nhãn `uptime` (GitHub báo qua email/app). Hồi phục → tự đóng issue |
| `deploy.yml` | `deployments: write` ở cấp workflow | chuyển xuống **job `deploy`** (zizmor `excessive-permissions`) |
| `dependabot.yml` | Actions hằng tháng, 1 PR | Actions **hằng tuần** (tối đa 5 PR) + **npm `/web`** và **Gradle `/android`** hằng tuần. Chỉ minor/patch, gộp nhóm, **bỏ qua semver-major**, cooldown 7 ngày |

## Thay đổi đi kèm trong code

- `lib/maintenance.js` `workflowStats24h`: đọc tối đa 10 trang × 100 run. Trước đây chỉ đọc 1 trang, nên khi có hơn 100 run/24h (Uptime + tick + snapshot) báo cáo bảo trì sẽ bị cắt. Có test mới trong `tests/zero-touch.test.mjs`.
- Sảnh Automation (`AutopilotPanel.js`):
  - gợi ý đổi thành "nhịp GitHub Actions mỗi 15 phút";
  - bỏ dòng cảnh báo "Chưa bật được nhịp mỗi giờ (biến ATF_TICK)" vì nhịp không còn phụ thuộc biến này.
- Biến `ATF_TICK` vẫn được website đồng bộ để hiển thị trạng thái, nhưng workflow không còn đọc biến này.
- `tests/repo-security.test.mjs`: test mới khóa toàn bộ cấu hình trên (lịch, job, quyền, Dependabot không nhảy bản lớn).

## Ghi chú vận hành

- Lịch `schedule` của GitHub chỉ chạy trên `main` và có thể trễ vài phút lúc GitHub tải cao. Nhịp `*/10` và `*/15` là mức "tối đa hợp lý": GitHub cho phép tối thiểu 5 phút, nhưng dưới 10 phút thì độ trễ của chính GitHub lớn hơn khoảng cách giữa hai lần chạy.
- Ngân sách bên ngoài vẫn được giữ:
  - **Monid** (trả phí): làm nóng 3 giờ/lần như cũ.
  - **Vercel Hobby**:
    - Uptime khoảng 35 nghìn request/tháng, tick khoảng 3 nghìn, snapshot khoảng 720.
    - Tổng cộng vẫn rất xa hạn mức 1 triệu lượt gọi function/tháng.
  - **Rate limit middleware**: Uptime dùng 8 request mỗi lần, dưới bucket 20/phút.
  - **GitHub API (GH_PAT)**: tick khoảng 20 lời gọi mỗi lần, tức khoảng 80/giờ, rất xa hạn mức 5.000/giờ.
- Lighthouse A/B trên PR mất khoảng 15–20 phút. Đây không phải check bắt buộc nên không chặn merge, chỉ cảnh báo.
- Muốn tắt nhanh một lịch: *Actions → chọn workflow → ⋯ → Disable workflow*.
