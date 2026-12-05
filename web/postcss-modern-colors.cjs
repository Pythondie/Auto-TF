// PostCSS: bo ban mau du phong cho trinh duyet KHONG co color-mix() (Chrome < 111, Safari < 16.2).
//
// Tailwind v4 sinh moi mau co do trong suot (bg-white/10, border-accent-200/30 ...) thanh 2 luat:
//   .x{background-color:#ffffff1a}@supports (color:color-mix(in lab,red,red)){.x{background-color:color-mix(...)}}
// Web nay da can trinh duyet hien dai (CSS nesting, @property, oklch trong bien theme) nen ban du phong khong
// bao gio duoc dung -> bo @supports (giu luat color-mix) + xoa khai bao du phong trung ngay truoc do.
// File CSS nho hon ~15%, it luat hon -> trinh duyet parse + tinh style nhanh hon tren dien thoai.
const SUPPORTS = /^\(\s*color\s*:\s*color-mix\(\s*in\s+lab\s*,\s*red\s*,\s*red\s*\)\s*\)$/;

function plugin() {
  return {
    postcssPlugin: "modern-colors",
    OnceExit(root) {
      root.walkAtRules("supports", (at) => {
        if (!SUPPORTS.test(at.params.trim())) return;
        // Luat du phong: luat cung selector ngay truoc @supports (Tailwind / Lightning CSS luon dat lien ke)
        const prev = at.prev();
        for (const child of at.nodes || []) {
          if (child.type !== "rule" || !prev || prev.type !== "rule" || prev.selector !== child.selector) continue;
          const props = new Set(child.nodes.filter((n) => n.type === "decl").map((d) => d.prop));
          prev.each((n) => { if (n.type === "decl" && props.has(n.prop)) n.remove(); });
          if (!prev.nodes.length) prev.remove();
        }
        at.replaceWith(at.nodes || []);
      });
    },
  };
}
plugin.postcss = true;

module.exports = plugin;
