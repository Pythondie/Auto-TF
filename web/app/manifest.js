// Web App Manifest -> /manifest.webmanifest (Next tu chen <link rel="manifest">).
// Cho phep "Cai dat" Website cua Trong Dai nhu ung dung tren dien thoai / may tinh.
export default function manifest() {
  return {
    id: "/",
    name: "Website của Trọng Đại",
    short_name: "Trọng Đại",
    description: "Mọi tiện ích trong một trang web: Tử vi, Tarot, Kinh Dịch, xem ngày, AI viết, ghi chú, giá vàng, tỷ giá, rạp phim, trạm game, điện thoại trên mây…",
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
      { name: "Quẻ sáng · Nhật ký", url: "/?app=huyenhoc&tab=nhatky", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "AI Viết", url: "/?app=aiwrite", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Ghi chú", url: "/?app=notes", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Giá vàng · Tỷ giá", url: "/?app=tienich", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Rạp phim", url: "/?app=cinema", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
