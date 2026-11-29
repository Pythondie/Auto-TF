// Danh sach workflow DUOC PHEP kich hoat tu website (whitelist).
// `file` la ten file trong .github/workflows/ - chi nhung file nay moi duoc goi API dispatch.
export const AUTOMATIONS = [
  {
    id: "rewards",
    icon: "🎁",
    name: "Microsoft Rewards Checker",
    schedule: "22:07 hằng ngày",
    source: "check_points.py",
    file: "rewards_checker.yml",
  },
  {
    id: "shopee",
    icon: "🛍️",
    name: "Shopee Xu Check-in",
    schedule: "08:23 hằng ngày",
    source: "shopee/checkin.py",
    file: "shopee_checkin.yml",
  },
  {
    id: "osint",
    icon: "🛡️",
    name: "OSINT Telegram Bot",
    schedule: "Chạy tay (poll 60 phút)",
    source: "osint_bot.py",
    file: "osint_bot.yml",
  },
  {
    id: "deploy",
    icon: "▲",
    name: "Website (trang này)",
    schedule: "Mỗi lần push lên main",
    source: "web/",
    file: "deploy.yml",
  },
];

export function findAutomation(id) {
  return AUTOMATIONS.find((a) => a.id === id) || null;
}
