import { defineConfig } from "vitest/config";

// Tests qui parlent à la vraie base locale (pnpm test:integration depuis la racine)
export default defineConfig({
  test: {
    include: ["src/**/*.integration.test.ts"],
    exclude: ["**/node_modules/**"],
  },
});
