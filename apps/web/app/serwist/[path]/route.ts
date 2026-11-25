import { createSerwistRoute } from "@serwist/turbopack";

// V06-17 · Le service worker de l'application installée (Serwist, décision 7), servi à /serwist/sw.js. Next.js 16 construit
// avec Turbopack, qui n'accepte pas encore les extensions de construction : Serwist assemble le fichier ici (esbuild), à
// la construction de l'application (page statique).
// Mise en cache AU DÉPART : seulement les feuilles de style et les polices (léger). Le reste se garde à la visite : voir
// app/sw.ts, qui ne garde JAMAIS une page de l'administration.
export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute(
  {
    swSrc: "app/sw.ts",
    useNativeEsbuild: true,
    globPatterns: [".next/static/**/*.{css,woff2}"],
  },
);
