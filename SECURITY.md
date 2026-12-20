# Bảo mật – các lớp phòng thủ (0 đồng)

Không hệ thống nào "không thể hack". Mục tiêu: mỗi kiểu tấn công phổ biến phải vượt **nhiều lớp độc lập**, và mọi lớp đều được kiểm tự động.

## 1. Chuỗi cung ứng (code / thư viện / CI)
| Lớp | Ở đâu | Chặn |
|---|---|---|
| Không chạy script cài đặt npm | `web/.npmrc` (`ignore-scripts=true`), `npm ci --ignore-scripts` trong mọi workflow, cả build trên Vercel | Sâu npm (kiểu Shai-Hulud 2025) chạy mã độc lúc `npm install` |
| Lockfile chỉ từ `registry.npmjs.org` + sha512, không gói mới có script cài đặt | `web/scripts/supply-chain.mjs` | Lockfile injection, tarball bị tráo, gói bị chiếm quyền thêm postinstall |
| Action ghim **mã commit 40 ký tự** | mọi `uses:` + `web/scripts/workflow-audit.mjs` | Tag `@v7` bị đổi sang mã độc (vụ tj-actions 2025) |
| Vercel CLI ghim cả cây phụ thuộc | `.github/tools/vercel/package-lock.json` | `vercel@latest` bị chiếm quyền trong job giữ mọi secret |
| Vá thư viện con có lỗ hổng của Vercel CLI (`overrides`, chỉ trong cùng phiên bản lớn) | `.github/tools/vercel/package.json` | zod, smol-toml, semver, path-to-regexp, js-yaml, ajv, minimatch cũ. Còn lại (`tar` 7, `undici` 5, `minimatch` 10 trong builder `@vercel/*`) chỉ vá được khi nhảy phiên bản lớn; CI chỉ chạy `vercel deploy` (build trên máy chủ Vercel) nên builder không chạy trên runner |
| `persist-credentials: false` | mọi checkout không cần push | Script / thư viện đọc trộm token git trong `.git/config` |
| Token qua `env`, không chèn `${{ }}` vào script | workflow + audit | Chèn lệnh shell qua tiêu đề PR / tên nhánh |
| Quyền token tối thiểu (`permissions:`) | mọi workflow (audit bắt buộc) | Token bị lộ cũng không ghi được repo |
| Quét secret thật trong repo | `web/scripts/secret-scan.sh` | Lỡ dán khóa Gemini / Tokns / GitHub / Telegram / khóa PEM vào code |
| Quét bundle client | `web/scripts/leak-scan.sh` | Secret / prompt server lọt ra trình duyệt |
| Dependabot (chỉ GitHub Actions, 1 PR/tháng) | `.github/dependabot.yml` | Ghim SHA cũ thiếu bản vá |

Workflow **Security** (`.github/workflows/security.yml`, ~15 giây) chạy 3 bước quét cho mọi PR, kể cả PR chỉ sửa workflow.

## 2. Edge (middleware)
- **Bẫy máy quét** (`web/lib/honeypot.ts`): `/.env`, `/.git`, `/wp-admin`, `*.php`, leo thư mục, Log4Shell `${jndi:`… → 404 ngay (không tốn function). ≥ 3 lần / 10 phút → IP bị giới hạn 20 request/phút và chặn hẳn route nặng (AI, đăng nhập, OTP) trong 30 phút. Không chặn vĩnh viễn (IP nhà mạng dùng chung).
- Rate limit theo IP (Upstash, dự phòng bộ nhớ) + theo route; route nặng 5/phút.
- API: chặn request không từ trình duyệt / khác nguồn (Origin + Fetch Metadata + header riêng), CSRF ký HMAC, chữ ký client chống phát lại (`API_SIG_ENFORCE=1` để bắt buộc).
- Thân request > 32 KB → 413 (route nhận dữ liệu lớn tự đọc theo luồng, đếm byte thật).

## 3. Trình duyệt
CSP nonce (không `unsafe-inline`), Trusted Types (chế độ báo cáo), HSTS preload, COOP/CORP, `frame-ancestors 'none'`, cookie `HttpOnly; Secure; SameSite=Strict`.

## 4. Server
So sánh secret hằng thời gian (cron, webhook, OTP), OTP giới hạn số lần nhập sai, SSRF: phân giải DNS ngay lúc kết nối + chặn IP nội bộ, kiểm chữ ký tệp tải lên (không tin mime), dữ liệu người dùng gửi cho AI được đánh dấu là *dữ liệu*, không phải chỉ dẫn.

## 5. Repo public (12/2026)
Code + lịch sử + log Actions đều công khai, nên an toàn **không** dựa vào việc giấu code: khoá chữ ký API là token theo
phiên, mọi khoá thật nằm trong GitHub Secrets / Vercel (*sensitive*). Thêm cho repo public:
- **CodeQL** (`.github/workflows/codeql.yml`) + **OpenSSF Scorecard** (`scorecard.yml`) → tab *Security › Code scanning*.
- Quét secret **từng commit của PR** (`secret-scan.sh --range`): merge giữ cả commit trung gian.
- **Dependency review**: PR thêm thư viện có lỗ hổng mức cao bị chặn.
- Cài đặt chỉ chủ repo bấm được (push protection, ruleset `main`, duyệt PR từ fork…): [`docs/security/public-repo.md`](docs/security/public-repo.md).

## Báo lỗ hổng
Vui lòng **không** mở issue công khai. Dùng tab **Security › Report a vulnerability** của repo (báo kín, chỉ chủ repo
thấy). Mình phản hồi trong 7 ngày; lỗ hổng được sửa trước rồi mới công bố.

## Khi lộ secret
1. Thu hồi / đổi khóa **ngay** tại nhà cung cấp (xoá khỏi code là chưa đủ – lịch sử git vẫn còn).
2. Cập nhật GitHub Secrets + biến môi trường Vercel, chạy lại Deploy.
