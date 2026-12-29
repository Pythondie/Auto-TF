import { Fragment } from "react";

// Phan dung san khau trang chu (khong state): nen den + hat phim, vat the Nguyet thuc, loader mo dau.
// Thuan CSS/HTML tu server -> hien ngay o khung hinh dau, khong cho JS. Moi lop trang tri: aria-hidden, khong nhan chuot.

/**
 * Nguyet thuc - nhan vat trung tam cua Sanh (ban sac mat trang cua diejj, ve lai don sac): dia trang toi co vet
 * mieng nui mo, vanh sang (corona), dai sang nghieng vat ngang (nua sau nam sau dia, nua truoc vat qua mat dia),
 * quy dao mong co mot "phi hanh gia" (cham sang) bay vong. Thuan CSS (gradient + blur nhe), khong anh, khong WebGL.
 */
export function Eclipse() {
  return (
    <div aria-hidden="true" data-eclipse="" className="ec">
      <div className="ec__tilt">
        <span className="ec__band ec__band--back" />
        <span className="ec__corona" />
        <span className="ec__disc" />
        <span className="ec__band ec__band--front" />
        <span className="ec__orbit"><span className="ec__satx"><span className="ec__saty" /></span></span>
      </div>
    </div>
  );
}

/** Nen den phu kin hinh nen theo theme (chi trang chu) + hat phim. */
export function Backdrop() {
  return (
    <>
      <div aria-hidden="true" className="home-bg" />
      <div aria-hidden="true" className="home-grain" />
    </>
  );
}

/**
 * Loader mo dau: cham sang -> o vuong bo tron -> vanh tron mo ra thanh Nguyet thuc, dem 0 -> 100% + thanh tien
 * trinh. CHI hien khi trinh duyet chay script (@media (scripting: enabled)) + khong giam chuyen dong; TU KET THUC bang
 * CSS sau ~0,85 giay (Task 57: truoc ~1,85 giay -> che hero + keo Speed Index; khong cho JS -> JS loi / cham van khong
 * bi khoa), luon pointer-events: none. Ten hero troi len ngay khi loader bat dau keo len (--ld 0.45s).
 * Da xem trong 30 phut (cookie) -> server khong render loader nua.
 */
export function Loader() {
  return (
    <div aria-hidden="true" className="h-loader" data-testid="home-loader">
      <div className="h-loader__orb">
        <span className="h-loader__ring" />
        <span className="h-loader__dot" />
      </div>
      <div className="h-loader__foot">
        <span className="h-loader__label">Đang mở Sảnh</span>
        <span className="h-loader__pct" />
        <span className="h-loader__bar" />
      </div>
    </div>
  );
}

/** Tach chu thanh tung tu (hien dan theo tu khi vao man hinh). Chi so --i duoc JS ghi (CSSOM) khi bat hieu ung. */
export function Words({ text }) {
  return String(text).split(/\s+/).filter(Boolean).map((w, i) => (
    <Fragment key={`${w}-${i}`}><span className="rv-w"><span>{w}</span></span>{" "}</Fragment>
  ));
}
