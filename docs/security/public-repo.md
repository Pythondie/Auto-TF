# Repo public – cài đặt bảo mật (bấm 1 lần, ~5 phút)

Repo chuyển public ngày 12/2026. Code, **toàn bộ lịch sử commit, log và artifact của Actions** ai cũng xem được.
Phần làm được bằng code đã có trong repo (xem mục cuối). Phần dưới đây là **cài đặt cần quyền quản trị repo**
(token của trợ lý không có – GitHub trả 403).

**Cách nhanh:** Actions › **Repo hardening** › Run workflow (`apply`). Workflow dùng secret `GH_PAT` (token của chủ repo)
để bật mục 1–3 bên dưới rồi in bảng trạng thái; chạy `check` để kiểm lại bất cứ lúc nào. Nếu báo *GH_PAT không có quyền
quản trị*: tạo token classic scope `repo` + `workflow` (hoặc fine-grained: chỉ repo này, *Administration: Read and write*
và các quyền cũ), cập nhật secret `GH_PAT` – **và cả biến `GH_PAT` trên Vercel** nếu không đặt `CRON_SECRET`
(token cron suy ra từ `GH_PAT`) – rồi chạy lại. Hoặc bấm tay theo các mục dưới.

## 1. Settings › Advanced Security (Code security)
Bật hết (repo public: miễn phí):
- **Dependency graph** · **Dependabot alerts** · **Dependabot security updates**
- **Secret Protection / Secret scanning** + **Push protection** (chặn ngay lúc push nếu có khoá thật)
  + *Scan for non-provider patterns* + *Validity checks*
- **Private vulnerability reporting** (người ngoài báo lỗ hổng kín qua tab Security, không đăng công khai)
- **Code scanning › CodeQL**: để **Advanced** (đã có `.github/workflows/codeql.yml`) – **đừng** bật *Default setup*
  (2 cấu hình sẽ đụng nhau).

## 2. Settings › Actions › General
- **Fork pull request workflows from outside collaborators** → *Require approval for all external contributors*
  (PR từ người lạ không tự chạy workflow; dù vậy workflow PR cũng không bao giờ nhận secret).
- **Workflow permissions** → *Read repository contents and packages permissions*; **bỏ tick**
  *Allow GitHub Actions to create and approve pull requests*. (Mọi workflow đã tự khai quyền tối thiểu.)
- **Actions permissions** → *Allow …, and select non-…*: tick *Allow actions created by GitHub* và thêm dòng
  `gradle/*, ossf/scorecard-action@*`; tick **Require actions to be pinned to a full-length commit SHA**.

## 3. Settings › Rules › Rulesets › New ruleset › **Import a ruleset**
Chọn file [`ruleset-main.json`](ruleset-main.json) → **Create**. Kết quả trên `main`:
- cấm xoá nhánh, cấm force-push (không ai viết lại được lịch sử, kể cả khi token bị lộ);
- mọi thay đổi phải qua PR có check **`verify`** (CI) và **`scan`** (Security) xanh;
- ngoại lệ duy nhất: bot **GitHub Actions** (workflow *data-probe* ghi kết quả khảo sát thẳng vào `main`).

Muốn sửa thẳng trên web GitHub (Upload files…) thì chọn *Create a new branch… and start a pull request*.

## 4. Settings › General
- Features: tắt **Wikis**, **Projects**, **Discussions** nếu không dùng (bớt chỗ cho spam / lừa đảo).
- Pull Requests: bật **Always suggest updating pull request branches**.

## 5. Tài khoản GitHub của bạn
- Bật **2FA** (ưu tiên passkey / app xác thực, không dùng SMS).
- Settings › Developer settings: xoá token cũ không dùng; token `GH_PAT` của repo nên là *fine-grained*, chỉ repo này,
  quyền tối thiểu, có hạn dùng.
- Settings › Applications: gỡ ứng dụng OAuth / GitHub App lạ.

## Đã làm bằng code (tự chạy)
| Lớp | File |
|---|---|
| CodeQL (JS/TS, Actions, Java, Python – bộ security-extended) mỗi PR + hằng tuần | `.github/workflows/codeql.yml` |
| OpenSSF Scorecard chấm điểm thực hành bảo mật | `.github/workflows/scorecard.yml` |
| Quét secret trong **từng commit của PR** (secret thêm rồi xoá vẫn còn trong lịch sử sau merge) | `security.yml` + `web/scripts/secret-scan.sh --range` |
| Chặn PR thêm thư viện có lỗ hổng mức cao | `security.yml` (dependency review) |
| CI chạy mọi PR (để đặt làm check bắt buộc) | `ci.yml` |
| Dependabot chờ bản phát hành 7 ngày (tránh bản vừa bị chiếm quyền) | `.github/dependabot.yml` |

## Lưu ý khi repo public
- **Log + Summary của Actions là công khai.** Workflow không bao giờ in giá trị secret (GitHub tự che), host Turso chỉ in đuôi,
  báo cáo chỉ in số đếm. Khi viết workflow mới: không `echo` dữ liệu người dùng, email, chat id, nội dung DB.
- **Artifact** (APK, AAB, gói Store) ai đăng nhập GitHub cũng tải được – không bao giờ đưa keystore / mật khẩu vào artifact
  (workflow Android đã xoá keystore trước khi gom file).
- Lịch sử còn token bot Telegram cũ (`test.py`, 09–10/2026) – **đã thu hồi**, vô hại. Không cần viết lại lịch sử.
