import js from "@eslint/js";
import astro from "eslint-plugin-astro";
import globals from "globals";
import tseslint from "typescript-eslint";

export default [
  {
    ignores: [
      "**/.astro/**",
      "**/.local-data/**",
      "**/coverage/**",
      "**/dist/**",
      "legacy/**",
      "**/node_modules/**",
      "tools/migration/reports/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...astro.configs["flat/recommended"],
  {
    files: ["**/*.{js,mjs,cjs,ts,mts,cts}"],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: ["apps/web/**/*.{astro,js,ts}"],
    languageOptions: {
      globals: globals.browser,
    },
  },
];
