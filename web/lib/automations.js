// Mo ta tieng Viet + thu tu hien thi cho cac workflow quen thuoc (cung la danh sach du phong khi GitHub loi).
// Danh sach that duoc quet tu .github/workflows (lib/workflow-catalog.js): workflow moi them vao repo tu xuat hien,
// workflow bi xoa tu bien mat. `cron` la lich theo UTC (giong file workflow); giao dien tu doi sang GMT+7.
export const AUTOMATIONS = [
  {
    id: "deploy",
    name: "Website (trang này)",
    description: "Build & deploy trang này lên Vercel qua GitHub Actions.",
    trigger: "push",
    source: "web/",
    file: "deploy.yml",
  },
  {
    id: "automation",
    name: "Bảo trì tự động (Zero-Touch)",
    description: "Dọn OTP hết hạn, kiểm tra luồng phát, chạy lịch hẹn / tự chạy lại job lỗi và gửi báo cáo Telegram mỗi sáng.",
    trigger: "cron",
    cron: "0 0 * * *",
    source: "web/app/api/cron/",
    file: "automation.yml",
  },
  {
    id: "ci",
    name: "Kiểm thử website (CI)",
    description: "Lint, unit test, build và kiểm tra HTTP mỗi khi code website thay đổi.",
    trigger: "push",
    source: "web/",
    file: "ci.yml",
  },
  {
    id: "lighthouse",
    name: "Đo hiệu năng Lighthouse",
    description: "Đo điểm Lighthouse (mobile) của bản production, lấy trung vị nhiều lần đo.",
    trigger: "manual",
    source: ".github/workflows/lighthouse.yml",
    file: "lighthouse.yml",
  },
];

export function findAutomation(id) {
  return AUTOMATIONS.find((a) => a.id === id) || null;
}
