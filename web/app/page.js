import RainEffect from "./_components/RainEffect";
import Desktop from "./_desktop/Desktop";
import HomeScreen from "./_desktop/HomeScreen";

// Trang chu = Desktop cua WebOS (Minimalist Gothic Cyberpunk): chi co mua roi, dong ho, Daily Quote
// va icon ung dung. Bang GitHub Actions (Microsoft Rewards, Shopee, OSINT Bot) nam trong ung dung
// "Automation Control" (mo tu icon / Dock / Ctrl K).
export default function Home() {
  return (
    <Desktop>
      <RainEffect />
      <HomeScreen />
    </Desktop>
  );
}
