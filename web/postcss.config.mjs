const config = {
  plugins: {
    "@tailwindcss/postcss": {},
    // Bo mau du phong (khong color-mix) ma Tailwind sinh kem - web chi ho tro trinh duyet hien dai
    "./postcss-modern-colors.cjs": {},
  },
};

export default config;
