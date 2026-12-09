import { CinemaShell } from "../cinema/_ui/ui";
import AccountView from "./_ui/AccountView";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Tài khoản",
  description: "Đăng ký tài khoản Website của Trọng Đại bằng Telegram để lưu dữ liệu lên Cloud và dùng lại trên mọi thiết bị.",
  path: "/tai-khoan",
  index: false,
});

export default function AccountPage() {
  return (
    <CinemaShell kicker="Website của Trọng Đại" title="Tài khoản">
      <AccountView />
    </CinemaShell>
  );
}
