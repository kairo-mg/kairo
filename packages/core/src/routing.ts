import { getCommunityByHost } from "./community";
import type { CommunityLookup } from "./community";
import type { Env } from "./cells";
import type { Community } from "./schemas/community";
import { normalizeHost } from "./schemas/host";

// ---------------------------------------------------------------------------
// Décision de routage par adresse : le proxy de apps/web demande « que faire de cette requête ? »,
// et ce fichier répond. Il ne connaît pas Next.js, donc il se teste sans serveur.
//
//   serve       -> l'adresse est celle d'une communauté active : on sert la page demandée ;
//   unknown     -> l'adresse n'est celle d'aucune communauté : page neutre « Adresse inconnue » (404) ;
//   unavailable -> on n'a pas pu le savoir (panne de base) : page neutre 503. Jamais « Adresse inconnue ».
// ---------------------------------------------------------------------------

export type RoutingDecision =
  { kind: "serve"; community: Community } | { kind: "unknown" } | { kind: "unavailable" };

// Les adresses qu'une personne tape à la main en développement quand elle n'utilise pas vdh.localhost
const BARE_LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

// DEV_FALLBACK_HOST : la communauté à utiliser quand on ouvre simplement http://localhost:3000.
//
// Ce repli est dangereux s'il s'active ailleurs qu'en développement : n'importe quelle adresse inconnue
// afficherait Vases d'honneur. Il est donc FERMÉ par défaut, et ne s'ouvre que si TOUT ceci est vrai :
//   - NODE_ENV vaut exactement « development » (pas « production », pas « test », pas absent) ;
//   - on n'est pas sur Vercel (ni VERCEL ni VERCEL_ENV) : les aperçus de demande de fusion sont aussi en
//     « production » côté NODE_ENV, mais on double la précaution ;
//   - la valeur est une adresse valide.
// Même alors, il ne s'applique qu'à localhost et 127.0.0.1 (voir decideRouting), jamais à un autre domaine
// inconnu : inconnu.localhost doit rester « Adresse inconnue ».
export function resolveFallbackHost(env: Env): string | null {
  if (env.NODE_ENV !== "development") return null;
  if (env.VERCEL || env.VERCEL_ENV) return null;
  return normalizeHost(env.DEV_FALLBACK_HOST);
}

export async function decideRouting(
  rawHost: string | null | undefined,
  lookup: (host: unknown) => Promise<CommunityLookup>,
  fallbackHost: string | null,
): Promise<RoutingDecision> {
  const host = normalizeHost(rawHost);
  if (host === null) {
    return { kind: "unknown" }; // adresse invalide ou absente : inutile d'interroger la base
  }

  const target = fallbackHost !== null && BARE_LOCAL_HOSTS.has(host) ? fallbackHost : host;
  const result = await lookup(target);

  if (result.status === "found") return { kind: "serve", community: result.community };
  if (result.status === "unknown") return { kind: "unknown" };
  return { kind: "unavailable" };
}

// La version branchée sur la vraie recherche
export const routeByHost = (rawHost: string | null | undefined, env: Env) =>
  decideRouting(rawHost, getCommunityByHost, resolveFallbackHost(env));
