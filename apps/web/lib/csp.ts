// Lot R7 · La politique de sécurité du contenu (en-tête Content-Security-Policy), posée sur toutes les réponses par
// next.config.ts. Elle dit au navigateur d'où une page a le droit de charger quelque chose : si un texte malveillant
// arrivait malgré tout dans une page (une faille d'échappement), il ne pourrait ni charger un script d'un autre site, ni
// envoyer des données ailleurs, ni afficher la page dans un cadre.
//
// Ce que Kaïro charge vraiment, et rien d'autre :
//   - scripts, styles, polices, service worker, manifeste : ce site seulement ('self'). Les polices sont servies par
//     next/font/local, jamais par un service de polices.
//   - 'unsafe-inline' pour les scripts : Next.js écrit de petits scripts dans la page (amorçage, données du rendu). Les
//     autoriser par un nonce rendrait chaque page dynamique et ferait perdre le cache des pages statiques. Le gain
//     principal reste : AUCUN script d'un autre site, aucune connexion vers un site non listé.
//   - 'unsafe-inline' pour les styles : le thème de l'église (couleurs) est posé dans app/layout.tsx (règle 10).
//   - images : ce site, data: (QR de la double authentification, fourni par Supabase Auth), blob:, et le stockage de
//     la base (logo de l'église).
//   - connexions : ce site, la base (Supabase : REST et temps réel) et Sentry en Europe (décision 22).
//   - caméra : le flux est attaché à la vidéo en mémoire (srcObject) ; media-src permet blob: pour les navigateurs
//     qui en ont besoin.
//   - aucun cadre, aucun plug-in, base et formulaires vers ce site seulement.
// En développement seulement, 'unsafe-eval' (rechargement à chaud de Next.js).

export type EnvCsp = {
  NEXT_PUBLIC_SUPABASE_URL?: string | undefined;
  NODE_ENV?: string | undefined;
};

// L'origine de la base de cette installation (la base locale en développement), si l'adresse est lisible
function origineBase(brute: string | undefined): string[] {
  if (brute === undefined || brute.trim() === "") return [];
  try {
    const url = new URL(brute);
    if (url.protocol !== "https:" && url.protocol !== "http:") return [];
    const temps = url.protocol === "https:" ? "wss:" : "ws:";
    return [url.origin, `${temps}//${url.host}`];
  } catch {
    return [];
  }
}

export function politiqueDeContenu(env: EnvCsp): string {
  const base = origineBase(env.NEXT_PUBLIC_SUPABASE_URL);
  const supabase = ["https://*.supabase.co", "wss://*.supabase.co"];
  const sentry = "https://*.ingest.de.sentry.io";
  const developpement = env.NODE_ENV === "development";
  const directives: [string, string[]][] = [
    ["default-src", ["'self'"]],
    ["script-src", ["'self'", "'unsafe-inline'", ...(developpement ? ["'unsafe-eval'"] : [])]],
    ["style-src", ["'self'", "'unsafe-inline'"]],
    ["img-src", ["'self'", "data:", "blob:", "https://*.supabase.co", ...base.slice(0, 1)]],
    ["font-src", ["'self'"]],
    ["connect-src", ["'self'", ...supabase, ...base, sentry]],
    ["media-src", ["'self'", "blob:"]],
    ["worker-src", ["'self'"]],
    ["manifest-src", ["'self'"]],
    ["frame-src", ["'none'"]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'self'"]],
    ["form-action", ["'self'"]],
    ["frame-ancestors", ["'none'"]],
  ];
  return directives.map(([nom, sources]) => `${nom} ${[...new Set(sources)].join(" ")}`).join("; ");
}
