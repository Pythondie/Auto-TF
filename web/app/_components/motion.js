// Variants + spring physics dung chung (tinh te, khong phô truong).
//
// CSP: site dung Content-Security-Policy nonce, style="..." trong HTML tu server bi chan.
//   - Phan tu render tu server CHI dung gesture (whileHover / whileTap) hoac `exit`,
//     hoac `initial={false}` + khong `animate` -> Framer Motion khong sinh style luc SSR.
//   - Phan tu chi co o client (drawer, nut, badge, thong bao) duoc dung variants day du
//     (Framer Motion ghi style qua CSSOM - CSP cho phep).
//   - KHONG dung <AnimatePresence mode="popLayout">: no chen the <style> dong -> bi CSP style-src chan.

// Chuyen dong chuan: tween 150-300ms cubic-bezier(0.4, 0, 0.2, 1) (= --ease-standard) cho fade / bien mat;
// Liquid Glass (kieu macOS 26): lo xo THAT cho phan tu xuat hien / phong to - vuot nhe (~5-8%) roi lang,
// khop --ease-spring trong globals.css. prefers-reduced-motion: globals.css + MotionConfig rut ve ~0.
export const EASE = [0.4, 0, 0.2, 1];
export const DUR = { fast: 0.15, base: 0.22, slow: 0.3 };
export const tween = (duration = DUR.base, extra = {}) => ({ type: "tween", duration, ease: EASE, ...extra });
const spring = (stiffness, damping, mass = 1) => ({ type: "spring", stiffness, damping, mass, restDelta: 0.001 });

/** Cua so / bang lon: zeta ~0.82 -> nay rat nhe, chac tay. */
export const liquidSpring = spring(420, 32, 0.9);
export const glassSpring = spring(380, 30);
export const snappySpring = spring(560, 34);
export const softSpring = spring(260, 28);
export const drawerSpring = spring(340, 36);
export const pointerSpring = { stiffness: 140, damping: 20, mass: 0.6 }; // useSpring bam con tro (khong phai transition)

/** The workflow: nhac nhe khi hover. */
export const cardVariants = { hover: { y: -4, scale: 1.01, transition: glassSpring } };

/** Mui ten "chi tiet" truot ra khi the duoc hover (ke thua tu the cha). */
export const nudgeVariants = {
  hover: { x: 2, y: -2, transition: glassSpring },
};

/** Phan tu xuat hien / bien mat. */
export const fadeVariants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: glassSpring },
  exit: { opacity: 0, y: -6, transition: tween(DUR.fast) },
};

export const popVariants = {
  hidden: { opacity: 0, scale: 0.9 },
  show: { opacity: 1, scale: 1, transition: snappySpring },
  exit: { opacity: 0, scale: 0.92, transition: tween(DUR.fast) },
};

/** Panel lon (login). */
export const panelVariants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { ...softSpring, staggerChildren: 0.05 } },
  exit: { opacity: 0, y: -10, transition: tween(DUR.base) },
};

/** Drawer truot tu phai + lop phu. */
export const drawerVariants = {
  hidden: { x: "100%" },
  show: { x: 0, transition: { ...drawerSpring, when: "beforeChildren", staggerChildren: 0.04 } },
  exit: { x: "100%", transition: tween(DUR.base) },
};

export const overlayVariants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: tween(DUR.base) },
  exit: { opacity: 0, transition: tween(DUR.fast) },
};

/** Danh sach run trong drawer: xuat hien lan luot. */
export const listVariants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.04, delayChildren: 0.04 } },
};

export const rowVariants = {
  hidden: { opacity: 0, x: 16 },
  show: { opacity: 1, x: 0, transition: glassSpring },
};
