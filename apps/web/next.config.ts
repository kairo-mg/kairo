import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  // Nos paquets exportent du TypeScript brut (pas de build) : Next doit les compiler lui-même
  transpilePackages: ["@kairo/core", "@kairo/db", "@kairo/ui", "@kairo/i18n", "@kairo/brand"],

  // En développement, Next refuse les requêtes dont l'origine n'est pas « localhost ». Les adresses de test
  // comme vdh.localhost:3000 en sont d'autres : sans cette ligne, leurs fichiers et le rechargement à chaud
  // peuvent être bloqués. (« * » vaut exactement un morceau d'adresse : vdh.localhost, pas a.b.localhost.)
  allowedDevOrigins: ["*.localhost"],

  // Lot F · Un écran déjà visité reste prêt 30 secondes dans le navigateur : revenir sur un onglet est instantané. Après
  // une action, router.refresh() vide ce cache (les formulaires le font) : aucun changement n'attend 30 secondes.
  experimental: {
    staleTimes: { dynamic: 30 },
  },

  // Cahier 6.6 et décision 19 : l'application n'est jamais indexée par les moteurs de recherche.
  // Cet en-tête est posé sur TOUTES les réponses, y compris les fichiers statiques : cette règle s'exécute
  // avant le proxy. On ne bloque PAS dans robots.txt : un robot bloqué ne lit jamais « ne pas indexer ».
  async headers() {
    return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }];
  },
};

// next-intl : relie i18n/request.ts (la langue et les textes de chaque requête) à Next.js. Sans routage par adresse.
const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

export default withNextIntl(nextConfig);
