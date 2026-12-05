// Web App Manifest -> /manifest.webmanifest (Next tu chen <link rel="manifest">).
// Cho phep "Cai dat" Toc vinhuni nhu ung dung tren dien thoai / may tinh.
export default function manifest() {
  return {
    id: "/",
    name: "Tộc vinhuni · Auto-TF",
    short_name: "Tộc vinhuni",
    description: "Cloud Phone: điện thoại Android 14 thật trên đám mây, mở ngay trong trình duyệt. Kèm Rạp phim, Máy tính, Kho dữ liệu, Trạm Game.",
    lang: "vi",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    display_override: ["window-controls-overlay", "standalone"],
    orientation: "any",
    background_color: "#000000",
    theme_color: "#000000",
    categories: ["productivity", "entertainment", "utilities"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Cloud Phone", url: "/?app=phone", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Rạp phim", url: "/?app=cinema", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Pomodoro", url: "/?app=pomodoro", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Hệ thống", url: "/?app=system", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Giới thiệu", url: "/gioi-thieu", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
