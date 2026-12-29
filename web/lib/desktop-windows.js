// Quan ly cua so Sanh (P0-2) - ham thuan, khong phu thuoc React / trinh duyet -> kiem thu duoc bang node --test.
//  - restoreWindows: tai lai trang chi khoi phuc 1 cua so dang dung (tren cung, khong thu gon) -> khong bao gio quay
//    lai mot man hinh roi bung chuc cua so. Vao thang Sanh "/" -> khoi phuc THU GON (Sanh luon hien, cuon duoc).
//  - windowLimit / enforceLimit: man hinh nho chi giu toi da N cua so; mo them thi dong cua so lau khong dung nhat.

/** So cua so toi da duoc mo cung luc theo chieu rong man hinh (px). */
export function windowLimit(width) {
  const w = Number(width) || 0;
  if (w < 640) return 2; //  dien thoai: cua so chiem ca man hinh -> 2 la du de chuyen qua lai
  if (w < 1024) return 3; // may tinh bang / laptop nho
  return 6;
}

/**
 * Giu toi da `limit` cua so: bo cua so co z thap nhat (lau khong dung nhat), khong bao gio bo `keepApp`
 * (cua so vua mo / dua len). Tra ve mang moi (hoac chinh `list` neu khong can bo).
 */
export function enforceLimit(list, limit, keepApp) {
  if (!Array.isArray(list) || list.length <= limit) return list;
  const drop = new Set(
    list
      .filter((w) => w.app !== keepApp)
      .sort((a, b) => a.z - b.z)
      .slice(0, list.length - Math.max(1, limit))
      .map((w) => w.app),
  );
  return list.filter((w) => !drop.has(w.app));
}

/**
 * Bo cuc luu lan truoc -> chi giu cua so dang dung (z cao nhat, khong thu gon). Khong co -> [] (man hinh chinh sach).
 * isKnown(appId): ung dung con ton tai khong (registry).
 * opts.minimized: khoi phuc o dang THU GON vao Dock (Dock van danh dau "dang mo", cham 1 lan la mo lai) - dung khi
 * vao thang Sanh "/" (khong ?app=): truoc day cua so cu bung ra che kin Sanh (dien thoai: phu ca man hinh -> trang
 * chu "khong cuon duoc", mach truyen Scrolltide khong bao gio hien) va URL bi viet thanh /<ung-dung>.
 */
export function restoreWindows(saved, isKnown = () => true, opts = {}) {
  if (!Array.isArray(saved)) return [];
  const top = saved
    .filter((w) => w && typeof w.app === "string" && isKnown(w.app) && !w.minimized)
    .sort((a, b) => (Number(b.z) || 0) - (Number(a.z) || 0))[0];
  if (!top) return [];
  return [{
    app: top.app, z: 1, x: Number(top.x) || 40, y: Number(top.y) || 56,
    minimized: Boolean(opts.minimized), maximized: Boolean(top.maximized), mini: Boolean(top.mini), payload: null,
  }];
}
