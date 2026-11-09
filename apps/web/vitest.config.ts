import { defineConfig } from "vitest/config";

export default defineConfig({
  // Les fichiers .tsx de l'application (layout, pages) sont écrits pour Next.js (jsx: "preserve") : pour les tests,
  // Vitest doit les transformer lui-même (Vite 8 utilise Oxc, plus esbuild, pour cela)
  oxc: { jsx: { runtime: "automatic" } },
  test: { include: ["**/*.test.ts"], exclude: ["**/node_modules/**", "**/.next/**"] },
});
