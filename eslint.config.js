import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

const D1_MSG = "Solo worker/src/data/ (y auth.ts) accede a D1. Llama a una función de data/ (AGENTS.md §4, DB-T10).";

export default tseslint.config(
  { ignores: ["dist/", ".wrangler/", "node_modules/", "worker/worker-configuration.d.ts", "docs/", "test-results/", "playwright-report/"] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    rules: {
      // Parámetros que se reciben por contrato y aún no se usan empiezan con _
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
    plugins: { "react-hooks": reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    files: ["worker/**/*.ts"],
    languageOptions: { globals: globals.serviceworker },
  },
  {
    // D1 no tiene RLS: la seguridad vive en las guardas de worker/src/data/ (spec 00 §4, patrones §5.6)
    files: ["worker/src/**/*.ts"],
    ignores: ["worker/src/data/**", "worker/src/auth.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        { selector: "MemberExpression[property.name='DB']", message: D1_MSG },
        { selector: "ObjectPattern > Property[key.name='DB']", message: D1_MSG },
      ],
      "no-restricted-imports": ["error", { patterns: [{ group: ["drizzle-orm/d1"], message: D1_MSG }] }],
    },
  },
  {
    files: ["scripts/**/*.{js,mjs,ts}", "*.config.{js,ts}", "tests/e2e/**/*.ts"],
    languageOptions: { globals: globals.node },
  },
);
