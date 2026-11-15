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

// ---------------------------------------------------------------------------
// Aperçus Vercel (V01-14). Chaque demande de fusion reçoit une adresse « *.vercel.app » qu'aucune communauté ne
// possède : sans règle, tout aperçu serait « Adresse inconnue ». PREVIEW_COMMUNITY_HOST dit quelle communauté montrer.
//
// Comme DEV_FALLBACK_HOST, cette règle est FERMÉE par défaut, et ne s'ouvre que si TOUT ceci est vrai :
//   - VERCEL_ENV vaut exactement « preview » (pas « production », pas « development », pas absent) ;
//   - PREVIEW_COMMUNITY_HOST est un domaine valide (celui d'une communauté de test, enregistré dans la base) ;
//   - au moins une adresse du déploiement se termine par « .vercel.app ».
// Et elle ne s'applique qu'aux adresses que VERCEL donne à CE déploiement (VERCEL_URL et VERCEL_BRANCH_URL, posées par
// Vercel, pas par le visiteur), jamais à un autre hôte « .vercel.app » : celui d'un autre projet, ou un domaine que
// quelqu'un a pointé vers nous, reste « Adresse inconnue ». Le domaine de production est toujours exclu.
// ---------------------------------------------------------------------------

export type PreviewRule = {
  // Les adresses du déploiement courant (normalisées)
  hosts: ReadonlySet<string>;
  // Le domaine de la communauté à montrer à leur place
  communityHost: string;
};

const VERCEL_SUFFIX = ".vercel.app";

export function resolvePreviewRule(env: Env): PreviewRule | null {
  if (env.VERCEL_ENV !== "preview") return null;
  const communityHost = normalizeHost(env.PREVIEW_COMMUNITY_HOST);
  if (communityHost === null) return null;

  const production = normalizeHost(env.VERCEL_PROJECT_PRODUCTION_URL);
  const hosts = new Set<string>();
  for (const brut of [env.VERCEL_URL, env.VERCEL_BRANCH_URL]) {
    const host = normalizeHost(brut);
    if (host === null || host === production) continue;
    if (host.endsWith(VERCEL_SUFFIX) && host.length > VERCEL_SUFFIX.length) hosts.add(host);
  }
  return hosts.size === 0 ? null : { hosts, communityHost };
}

export async function decideRouting(
  rawHost: string | null | undefined,
  lookup: (host: unknown) => Promise<CommunityLookup>,
  fallbackHost: string | null,
  preview: PreviewRule | null = null,
): Promise<RoutingDecision> {
  const host = normalizeHost(rawHost);
  if (host === null) {
    return { kind: "unknown" }; // adresse invalide ou absente : inutile d'interroger la base
  }

  let target = host;
  if (fallbackHost !== null && BARE_LOCAL_HOSTS.has(host)) target = fallbackHost;
  else if (preview !== null && preview.hosts.has(host)) target = preview.communityHost;
  const result = await lookup(target);

  if (result.status === "found") return { kind: "serve", community: result.community };
  if (result.status === "unknown") return { kind: "unknown" };
  return { kind: "unavailable" };
}

// La version branchée sur la vraie recherche
export const routeByHost = (rawHost: string | null | undefined, env: Env) =>
  decideRouting(rawHost, getCommunityByHost, resolveFallbackHost(env), resolvePreviewRule(env));
