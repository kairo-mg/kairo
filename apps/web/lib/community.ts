import { routeByHost, type Community } from "@kairo/core";
import { headers } from "next/headers";
import { cache } from "react";
// Lot P1 · Le cache partagé de la recherche de communauté, branché avant la première recherche (Vercel seulement)
import "./cache-partage";

// La communauté de la requête en cours, ou null (adresse inconnue, panne : les pages neutres n'ont pas de thème).
//
// On relit la communauté depuis l'en-tête host, au lieu de la recevoir du proxy : un cookie est écrit par le visiteur,
// et un en-tête interne n'est sûr que si le proxy passe sur toutes les routes (décision de V01-09). On passe par
// routeByHost, comme le proxy, pour que le repli local (localhost -> vdh.localhost) s'applique ici aussi.
//
// « cache » de React : la recherche n'a lieu qu'UNE fois par requête, même si le layout et dix composants la demandent.
// (Entre deux requêtes, getCommunityByHost garde son cache en mémoire 60 s, et sur Vercel le cache partagé de la
// région, lib/cache-partage.ts : une seule recherche par domaine et par minute pour toutes les instances.)
//
// Lire l'en-tête rend la page DYNAMIQUE, et c'est voulu : une page prégénérée serait la même pour tous les visiteurs,
// et la communauté de l'un pourrait être servie à l'autre.
export const getCurrentCommunity = cache(async (): Promise<Community | null> => {
  const host = (await headers()).get("host");
  const decision = await routeByHost(host, process.env);
  return decision.kind === "serve" ? decision.community : null;
});
