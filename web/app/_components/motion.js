// Variants + spring physics dung chung (tinh te, khong phô truong).
//
// CSP: site dung Content-Security-Policy nonce, style="..." trong HTML tu server bi chan.
//   - Phan tu render tu server CHI dung gesture (whileHover / whileTap) hoac `exit`,
//     hoac `initial={false}` + khong `animate` -> Framer Motion khong sinh style luc SSR.
//   - Phan tu chi co o client (drawer, nut, badge, thong bao) duoc dung variants day du
//     (Framer Motion ghi style qua CSSOM - CSP cho phep).
//   - KHONG dung <AnimatePresence mode="popLayout">: no chen the <style> dong -> bi CSP style-src chan.

export const glassSpring = { type: "spring", stiffness: 280, damping: 28, mass: 0.9 };
export const snappySpring = { type: "spring", stiffness: 460, damping: 30, mass: 0.7 };
export const softSpring = { type: "spring", stiffness: 160, damping: 24, mass: 1 };
export const drawerSpring = { type: "spring", stiffness: 300, damping: 34, mass: 0.9 };
export const pointerSpring = { stiffness: 140, damping: 20, mass: 0.6 };

/** The workflow: nhac nhe khi hover. */
export const cardVariants = { hover: { y: -4, scale: 1.01, transition: glassSpring } };

/** Mui ten "chi tiet" truot ra khi the duoc hover (ke thua tu the cha). */
export const nudgeVariants = {
  hover: { x: 2, y: -2, transition: glassSpring },
};

/** Phan tu xuat hien / bien mat. */
export const fadeVariants = {
  hidden: { opacity: 0, y: 8, filter: "blur(4px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: glassSpring },
  exit: { opacity: 0, y: -6, filter: "blur(4px)", transition: { duration: 0.16 } },
};

export const popVariants = {
  hidden: { opacity: 0, scale: 0.9 },
  show: { opacity: 1, scale: 1, transition: snappySpring },
  exit: { opacity: 0, scale: 0.92, transition: { duration: 0.14 } },
};

/** Panel lon (login). */
export const panelVariants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { ...softSpring, staggerChildren: 0.05 } },
  exit: { opacity: 0, y: -10, transition: { duration: 0.22 } },
};

/** Drawer truot tu phai + lop phu. */
export const drawerVariants = {
  hidden: { x: "100%" },
  show: { x: 0, transition: { ...drawerSpring, when: "beforeChildren", staggerChildren: 0.04 } },
  exit: { x: "100%", transition: { type: "spring", stiffness: 380, damping: 40 } },
};

export const overlayVariants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: 0.25 } },
  exit: { opacity: 0, transition: { duration: 0.2 } },
};

/** Danh sach run trong drawer: xuat hien lan luot. */
export const listVariants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.05, delayChildren: 0.05 } },
};

export const rowVariants = {
  hidden: { opacity: 0, x: 16 },
  show: { opacity: 1, x: 0, transition: glassSpring },
};
