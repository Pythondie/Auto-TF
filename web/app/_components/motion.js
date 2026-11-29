// Bo variants + spring physics dung chung cho toan bo giao dien Liquid Glass.
//
// Luu y CSP: site dung Content-Security-Policy nonce (khong 'unsafe-inline'), nen thuoc tinh
// style="..." trong HTML render tu server bi chan. Vi vay:
//   - Phan tu render tu server (the automation) CHI dung gesture (whileHover / whileTap):
//     khong co `initial` / `animate` -> Framer Motion khong sinh style="..." luc SSR.
//   - Phan tu chi xuat hien phia client (login, nut, badge, thong bao) dung variants day du,
//     vi luc do Framer Motion ghi style qua CSSOM (duoc CSP cho phep).

/** Lo xo "kinh long": nhanh, dam vua, hoi nay nhe. */
export const liquidSpring = { type: "spring", stiffness: 260, damping: 22, mass: 0.9 };
/** Lo xo dan hoi hon cho icon / nut nho. */
export const bouncySpring = { type: "spring", stiffness: 420, damping: 15, mass: 0.7 };
/** Lo xo mem cho panel lon xuat hien. */
export const softSpring = { type: "spring", stiffness: 140, damping: 20, mass: 1 };
/** Lo xo cho parallax theo chuot (co do tre "chat long"). */
export const pointerSpring = { stiffness: 150, damping: 18, mass: 0.6 };

/** The automation: phong len khi hover. */
export const cardVariants = {
  rest: { scale: 1, y: 0, transition: liquidSpring },
  hover: { scale: 1.02, y: -6, transition: liquidSpring },
};

/** Icon trong the: nghieng + nay khi the duoc hover (ke thua tu the cha). */
export const iconVariants = {
  rest: { scale: 1, rotate: 0, transition: bouncySpring },
  hover: { scale: 1.12, rotate: -8, transition: bouncySpring },
};

/** Mui ten / chi tiet nho truot ra khi hover. */
export const nudgeVariants = {
  rest: { x: 0, y: 0, transition: liquidSpring },
  hover: { x: 3, y: -3, transition: liquidSpring },
};

/** Panel kinh xuat hien (login). */
export const panelVariants = {
  hidden: { opacity: 0, y: 24, scale: 0.97 },
  show: {
    opacity: 1, y: 0, scale: 1,
    transition: { ...softSpring, when: "beforeChildren", staggerChildren: 0.06 },
  },
  exit: { opacity: 0, y: -12, scale: 0.98, transition: { duration: 0.25, ease: [0.4, 0, 1, 1] } },
};

/** Phan tu con trong panel / chuyen trang thai. */
export const itemVariants = {
  hidden: { opacity: 0, y: 10, filter: "blur(6px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: liquidSpring },
  exit: { opacity: 0, y: -8, filter: "blur(6px)", transition: { duration: 0.18 } },
};

/** Khu vuc nut / trang thai trong the (xuat hien sau khi dang nhap). */
export const actionsVariants = {
  hidden: { opacity: 0, height: 0 },
  show: {
    opacity: 1, height: "auto",
    transition: { ...softSpring, staggerChildren: 0.05, delayChildren: 0.05 },
  },
  exit: { opacity: 0, height: 0, transition: { duration: 0.2 } },
};

/** Badge / thong bao nho bat ra. */
export const popVariants = {
  hidden: { opacity: 0, scale: 0.85, y: 4 },
  show: { opacity: 1, scale: 1, y: 0, transition: bouncySpring },
  exit: { opacity: 0, scale: 0.9, transition: { duration: 0.15 } },
};

/** Nut pha le: nhac len khi hover (nhan xuong dung CSS active:scale-95). */
export const buttonVariants = {
  rest: { y: 0, transition: bouncySpring },
  hover: { y: -2, transition: bouncySpring },
};
