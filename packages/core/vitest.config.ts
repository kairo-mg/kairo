import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    // Les tests d'intégration ont besoin de la vraie base : ils ont leur propre commande (test:integration)
    exclude: ["**/node_modules/**", "**/*.integration.test.ts"],
  },
});
