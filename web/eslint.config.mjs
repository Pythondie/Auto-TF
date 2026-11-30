// ESLint (flat config) - chay trong CI moi lan push / PR: `npm run lint` (0 loi, 0 canh bao).
// Tuong duong "next/core-web-vitals" (Next.js + React + React Hooks + jsx-a11y) cho file JS/JSX.
// File .ts (middleware) duoc `next build` kiem tra kieu; typescript-eslint chua ho tro TypeScript 7.
import nextPlugin from "@next/eslint-plugin-next";
import jsxA11y from "eslint-plugin-jsx-a11y";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

const config = [
  { ignores: [".next/**", "node_modules/**", "public/**", "next-env.d.ts", "**/*.ts"] },
  {
    files: ["**/*.{js,jsx,mjs}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, ...globals.node },
    },
    settings: { react: { version: "19" } },
    plugins: { "@next/next": nextPlugin, react, "react-hooks": reactHooks, "jsx-a11y": jsxA11y },
    rules: {
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs["core-web-vitals"].rules,
      ...react.configs.flat.recommended.rules,
      ...react.configs.flat["jsx-runtime"].rules,
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.flatConfigs.recommended.rules,
      // Nhom luat React Compiler cua react-hooks v7 (du an KHONG bat React Compiler): bao loi ca mau hop le
      // (dong bo state tu localStorage / prop sau khi mount, doc ref trong handler...). Luat co ban
      // rules-of-hooks + exhaustive-deps van la LOI.
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/refs": "off",
      "react-hooks/static-components": "off",
      "react-hooks/purity": "off",
      "react/prop-types": "off",
      "no-unused-vars": ["error", { args: "none", ignoreRestSiblings: true, caughtErrors: "none" }],
      "no-undef": "error",
    },
  },
];

export default config;
