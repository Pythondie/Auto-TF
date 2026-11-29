// Danh sach workflow DUOC PHEP dieu khien tu website (whitelist).
// `file` la ten file trong .github/workflows/ - chi nhung file nay moi duoc goi API.
// `cron` la lich theo UTC (giong file workflow); giao dien tu doi sang GMT+7.
export const AUTOMATIONS = [
  {
    id: "rewards",
    name: "Microsoft Rewards Checker",
    description: "Kiểm tra điểm Microsoft Rewards của tất cả tài khoản và gửi báo cáo về Telegram.",
    trigger: "cron",
    cron: "7 15 * * *",
    source: "check_points.py",
    file: "rewards_checker.yml",
  },
  {
    id: "shopee",
    name: "Shopee Xu Check-in",
    description: "Điểm danh nhận Xu Shopee mỗi ngày bằng phiên đăng nhập đã lưu.",
    trigger: "cron",
    cron: "23 1 * * *",
    source: "shopee/checkin.py",
    file: "shopee_checkin.yml",
  },
  {
    id: "osint",
    name: "OSINT Telegram Bot",
    description: "Bot Telegram quét thông tin domain / IP theo lệnh /scan của admin (poll 60 phút).",
    trigger: "manual",
    source: "osint_bot.py",
    file: "osint_bot.yml",
  },
  {
    id: "deploy",
    name: "Website (trang này)",
    description: "Build & deploy trang này lên Vercel qua GitHub Actions.",
    trigger: "push",
    source: "web/",
    file: "deploy.yml",
  },
];

export function findAutomation(id) {
  return AUTOMATIONS.find((a) => a.id === id) || null;
}
