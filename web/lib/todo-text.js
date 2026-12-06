// Tach danh sach viec tu ghi chu (dung chung: app Ghi chu -> "Tao viec tu ghi chu"). Ham thuan, khong phu thuoc trinh duyet.

/** Tach dong dang "- viec", "* viec", "• viec", "[ ] viec", "1. viec", "2) viec" thanh danh sach viec (toi da 30, moi viec <= 120 ky tu). */
export function linesToTasks(text) {
  return String(text || "").split("\n")
    .map((l) => l.trim().match(/^(?:[-*•]|\[\s?\]|\d+[.)])\s+(.+)$/)?.[1]?.trim().slice(0, 120))
    .filter(Boolean)
    .slice(0, 30);
}
