import { FlatCompat } from "@eslint/eslintrc";
import { architecture } from "./scripts/architectureRules.mjs";

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });
const config = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  { ignores: [".next/**", "out/**", "next-env.d.ts", ".omx/**", "test-results/**", "playwright-report/**"] },
  { files: ["src/**/*.{ts,tsx}"], plugins: { cna: architecture }, rules: { "cna/boundaries": "error" } },
];
export default config;
