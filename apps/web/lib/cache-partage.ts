import { setSharedCommunityCache, type SharedCommunityCache } from "@kairo/core";
import { getCache } from "@vercel/functions";

// Lot P1 · Le cache partagé de la recherche de communauté : le Runtime Cache de Vercel (décision 27).
//
// Pourquoi : sur Vercel, le proxy et les pages tournent dans des processus séparés ; le cache en mémoire de
// getCommunityByHost ne servait presque jamais (mesures du 25 novembre 2026). Le Runtime Cache est partagé par toutes
// les instances d'une RÉGION, séparé entre Preview et Production, et propre au projet (offre Pro).
//
// Ce module est SERVEUR SEULEMENT (proxy, pages, routes) : @vercel/functions tire des modules de Node, et
// packages/core, importé aussi par des composants du navigateur, ne connaît qu'une interface (SharedCommunityCache).
//
// Hors de Vercel (local, CI, tests), rien n'est branché : getCache retomberait sur un cache en mémoire avec un
// avertissement, sans rien apporter de plus que le cache en mémoire de getCommunityByHost.
//
// La clé n'est PAS hachée : le hachage par défaut de getCache tient sur 32 bits, et deux domaines pourraient tomber
// sur la même clé. La clé reste le domaine normalisé (packages/core le revérifie aussi à la lecture).

export function adaptateurRuntimeCache(): SharedCommunityCache {
  const cache = getCache({ namespace: "kairo", keyHashFunction: (cle) => cle });
  return {
    get: (cle) => cache.get(cle),
    // « name » sert au tableau de bord de Vercel : un libellé fixe, pas le domaine
    set: (cle, valeur, { ttl }) => cache.set(cle, valeur, { ttl, name: "communaute" }),
    delete: (cle) => cache.delete(cle),
  };
}

let adaptateur: SharedCommunityCache | undefined;

export function brancherCachePartage(
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (env.VERCEL !== "1") return false;
  adaptateur ??= adaptateurRuntimeCache();
  setSharedCommunityCache(adaptateur);
  return true;
}

// Branché dès l'import, avant la première recherche (proxy.ts, lib/community.ts, route du crochet de courriel)
brancherCachePartage();
