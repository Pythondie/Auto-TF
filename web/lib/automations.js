// Danh sach workflow DUOC PHEP kich hoat tu website (whitelist).
// `file` la ten file trong .github/workflows/ - chi nhung file nay moi duoc goi API dispatch.
export const AUTOMATIONS = [
  {
    id: "rewards",
    icon: "🎁",
    name: "Microsoft Rewards Checker",
    schedule: "22:07 hằng ngày",
    description: "Kiểm tra điểm Microsoft Rewards của tất cả tài khoản và gửi báo cáo về Telegram.",
    source: "check_points.py",
    file: "rewards_checker.yml",
  },
  {
    id: "shopee",
    icon: "🛍️",
    name: "Shopee Xu Check-in",
    schedule: "08:23 hằng ngày",
    description: "Điểm danh nhận Xu Shopee mỗi ngày bằng phiên đăng nhập đã lưu.",
    source: "shopee/checkin.py",
    file: "shopee_checkin.yml",
  },
  {
    id: "osint",
    icon: "🛡️",
    name: "OSINT Telegram Bot",
    schedule: "Chạy tay (poll 60 phút)",
    description: "Bot Telegram quét thông tin domain / IP theo lệnh /scan của admin.",
    source: "osint_bot.py",
    file: "osint_bot.yml",
  },
  {
    id: "deploy",
    icon: "▲",
    name: "Website (trang này)",
    schedule: "Mỗi lần push lên main",
    description: "Build & deploy trang này lên Vercel qua GitHub Actions.",
    source: "web/",
    file: "deploy.yml",
  },
];

export function findAutomation(id) {
  return AUTOMATIONS.find((a) => a.id === id) || null;
}
