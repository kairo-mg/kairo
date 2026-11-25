import { getCellConfig, isLocalHost } from "@kairo/core";
import { createSessionClient, type SessionClient } from "@kairo/db";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { getCurrentCommunity } from "../community";

// Lot M · Le délai maximal d'un appel des EXPORTS Excel (V07-09). Un export d'un an peut dépasser les 3 secondes du
// délai par défaut (DEFAULT_TIMEOUT_MS, packages/db) : 15 secondes pour ces seules routes, les pages gardent 3 s.
export const EXPORT_TIMEOUT_MS = 15000;

// Le client Supabase AVEC SESSION, pour les composants serveur, les Server Actions et les routes (V02-01).
//
// - Il parle à la cellule de la COMMUNAUTÉ de la requête (décision 24) : c'est là que vivent ses comptes. L'adresse
//   et la clé publique viennent de packages/core (getCellConfig, règle 9).
// - Sans communauté (adresse inconnue, panne) : null. Une page neutre n'a jamais de session.
// - « cache » de React : UN client par requête, partagé par les composants de cette requête, jamais entre deux
//   requêtes (il porte les cookies d'une seule personne).
// - Écrire un cookie depuis un composant serveur est interdit par Next.js : on l'ignore alors, car le proxy
//   (lib/supabase/proxy.ts) a déjà rafraîchi la session avant la page. Dans une Server Action, l'écriture marche.
async function creerClient(timeoutMs?: number): Promise<SessionClient | null> {
  const community = await getCurrentCommunity();
  if (community === null) return null;

  const { url, publishableKey } = getCellConfig(community.cell);
  const magasin = await cookies();
  const entetes = await headers();
  const host = entetes.get("host");

  return createSessionClient(
    url,
    publishableKey,
    {
      getAll: () => magasin.getAll(),
      setAll: (liste) => {
        try {
          for (const { name, value, options } of liste) magasin.set(name, value, options);
        } catch {
          // Composant serveur : pas d'écriture possible ici, le proxy s'en est chargé
        }
      },
    },
    // V02-16 : la signature du navigateur, pour que « Mes appareils » reconnaisse l'appareil.
    // timeoutMs absent : le délai par défaut de packages/db (3 secondes).
    {
      secure: !isLocalHost(host),
      userAgent: entetes.get("user-agent"),
      ...(timeoutMs === undefined ? {} : { timeoutMs }),
    },
  );
}

// Le client de toutes les pages, actions et routes : délai par défaut (3 secondes)
export const getServerSupabase = cache((): Promise<SessionClient | null> => creerClient());

// Le client des SEULES routes d'export (lib/exports/route.ts) : délai de 15 secondes. Une fonction distincte, et non
// un paramètre de getServerSupabase, car « cache » rendrait le même client à toute la requête, quel que soit le délai.
export const getServerSupabaseLong = cache((): Promise<SessionClient | null> =>
  creerClient(EXPORT_TIMEOUT_MS),
);
