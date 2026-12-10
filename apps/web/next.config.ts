import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { politiqueDeContenu } from "./lib/csp";

const nextConfig: NextConfig = {
  // Nos paquets exportent du TypeScript brut (pas de build) : Next doit les compiler lui-même
  transpilePackages: ["@kairo/core", "@kairo/db", "@kairo/ui", "@kairo/i18n", "@kairo/brand"],

  // Lot R7 · ExcelJS (exports et import) est chargé par Node tel quel, sans passer par Turbopack. Sa dépendance unzipper,
  // dans sa version corrigée (0.12.4, alerte de sécurité), contient un require("@aws-sdk/client-s3") pour lire des
  // fichiers sur S3 : jamais appelé ici, mais Turbopack refuse d'empaqueter un module introuvable.
  serverExternalPackages: ["exceljs"],

  // En développement, Next refuse les requêtes dont l'origine n'est pas « localhost ». Les adresses de test
  // comme vdh.localhost:3000 en sont d'autres : sans cette ligne, leurs fichiers et le rechargement à chaud
  // peuvent être bloqués. (« * » vaut exactement un morceau d'adresse : vdh.localhost, pas a.b.localhost.)
  allowedDevOrigins: ["*.localhost"],

  // Lot F · Un écran déjà visité reste prêt 30 secondes dans le navigateur : revenir sur un onglet est instantané. Après
  // une action, router.refresh() vide ce cache (les formulaires le font) : aucun changement n'attend 30 secondes.
  experimental: {
    // Lot P3 · Un onglet préchargé (barre du bas, prefetch={true}) est gardé 30 s au plus, comme une page visitée : jamais
    // les 5 minutes par défaut (une cloche ou un direct en retard). 30 s est le minimum accepté par Next.
    staleTimes: { dynamic: 30, static: 30 },
  },

  // Lot M · Pas d'en-tête « X-Powered-By: Next.js » : inutile d'annoncer à un attaquant l'outil et sa famille de failles.
  poweredByHeader: false,

  // Cahier 6.6 et décision 19 : l'application n'est jamais indexée par les moteurs de recherche.
  // Cet en-tête est posé sur TOUTES les réponses, y compris les fichiers statiques : cette règle s'exécute
  // avant le proxy. On ne bloque PAS dans robots.txt : un robot bloqué ne lit jamais « ne pas indexer ».
  //
  // Lot M · En-têtes de sécurité, sur toutes les réponses aussi :
  //   - X-Frame-Options DENY : aucune page ne s'affiche dans un cadre (iframe) d'un autre site. Sans lui, un site piégé
  //     pourrait afficher /admin en transparence et faire cliquer un pasteur connecté sans qu'il le voie (clickjacking :
  //     archiver une fiche, lancer un export). Aucune page de Kaïro n'est prévue dans un cadre, même chez nous.
  //   - X-Content-Type-Options nosniff : le navigateur respecte le type annoncé et ne « devine » pas qu'un fichier est
  //     un script (un logo ou un fichier téléversé ne s'exécute jamais).
  //   - Referrer-Policy strict-origin-when-cross-origin : vers un autre site, on n'envoie que l'origine, jamais le
  //     chemin (/admin/fideles/<id>, un lien d'invitation) ; rien du tout depuis HTTPS vers HTTP.
  //   - Content-Security-Policy (lot R7) : d'où une page peut charger scripts, images et connexions (lib/csp.ts, le
  //     détail et les raisons). Lue à la construction : l'adresse de la base de cette installation y est.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Content-Security-Policy", value: politiqueDeContenu(process.env) },
        ],
      },
    ];
  },
};

// next-intl : relie i18n/request.ts (la langue et les textes de chaque requête) à Next.js. Sans routage par adresse.
const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

export default withNextIntl(nextConfig);
