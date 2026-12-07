import { redirect } from "next/navigation";

// /settings (truoc day 404): cai dat chung nam o ung dung Hệ thống tren Sanh -> chuyen thang toi do.
// Tuy bien giao dien VIP van o /settings/theme.
export default function SettingsPage() {
  redirect("/?app=system");
}
