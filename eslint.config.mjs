// @ts-check
import tseslint from "typescript-eslint";

// Config partagée du dépôt. La config Next.js s'ajoutera dans apps/web (V01-03).
export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/.next/**",
      "**/.turbo/**",
      "**/dist/**",
      "**/coverage/**",
      "**/playwright-report/**",
      "**/test-results/**",
      "packages/db/src/database.types.ts", // généré par `pnpm db:types`
    ],
  },
  ...tseslint.configs.recommended,
  {
    rules: {
      // Règle 17 : un `any` doit être justifié par un commentaire `// any : <raison>`
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },
);
