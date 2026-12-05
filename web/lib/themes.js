// Danh sach theme giao dien (dung chung server + client, KHONG chua secret).
// Bang mau / font / radius / blur cua tung theme: app/themes.css (tu sinh boi scripts/gen-themes.mjs).
import GENERATED from "./themes.generated.json";

// v2: doi giao dien mac dinh sang Pha Le (den trang) -> moi nguoi (ke ca da tung chon theme cu) thay giao dien moi;
// van chon lai duoc theme cu trong Cai dat.
export const THEME_COOKIE = "atf_theme2";
export const THEME_STORE_KEY = "ui.theme.v2"; // localStorage (qua _lib/storage, co tien to)
export const DEFAULT_THEME = "pha-le";

const INFO = {
  "pha-le": {
    tagline: "Chỉ trắng và đen, kính lỏng trong suốt, Trái Đất phía sau",
    fonts: "Inter",
    preload: ["/fonts/inter-latin-wght-normal.woff2"],
  },
  "tro-tan": {
    tagline: "Than hồng, vàng tro, đỏ thẫm — dark fantasy mặc định",
    fonts: "Cormorant Garamond · Inter",
    preload: ["/fonts/inter-latin-wght-normal.woff2", "/fonts/cormorant-garamond-latin-wght-normal.woff2"],
    // Chu nghieng cua font tieu de (Loi sam hom nay o sanh = LCP trang chu) - chi preload o trang chu
    italic: "/fonts/cormorant-garamond-latin-wght-italic.woff2",
  },
  "huyet-nguyet": {
    tagline: "Đỏ máu trên nền đêm, góc cạnh gothic, tiêu đề chập chờn",
    fonts: "Grenze Gotisch · Inter",
    preload: ["/fonts/inter-latin-wght-normal.woff2", "/fonts/grenze-gotisch-latin-wght-normal.woff2"],
  },
  "bang-gia": {
    tagline: "Xanh băng và bạc, kính trong suốt, tuyết rơi khẽ",
    fonts: "Space Grotesk · Lexend",
    preload: ["/fonts/lexend-latin-wght-normal.woff2", "/fonts/space-grotesk-latin-wght-normal.woff2"],
  },
  "co-tu": {
    tagline: "Giấy da cổ, mực nâu, thư viện của những bản thảo thất lạc",
    fonts: "EB Garamond",
    preload: ["/fonts/eb-garamond-latin-wght-normal.woff2"],
    italic: "/fonts/eb-garamond-latin-wght-italic.woff2",
  },
};

export const THEMES = Object.freeze(
  Object.entries(GENERATED).map(([id, t]) => Object.freeze({ id, ...t, ...INFO[id] })),
);
export const THEME_IDS = THEMES.map((t) => t.id);

/** Gia tri la / hong -> theme mac dinh. */
export const normalizeTheme = (value) => (THEME_IDS.includes(value) ? value : DEFAULT_THEME);
export const themeMeta = (id) => THEMES.find((t) => t.id === normalizeTheme(id));
