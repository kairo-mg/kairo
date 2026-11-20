import { getCellConfig, isLocalHost } from "@kairo/core";
import { createSessionClient, type SessionClient } from "@kairo/db";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { getCurrentCommunity } from "../community";

// Le client Supabase AVEC SESSION, pour les composants serveur, les Server Actions et les routes (V02-01).
//
// - Il parle à la cellule de la COMMUNAUTÉ de la requête (décision 24) : c'est là que vivent ses comptes. L'adresse
//   et la clé publique viennent de packages/core (getCellConfig, règle 9).
// - Sans communauté (adresse inconnue, panne) : null. Une page neutre n'a jamais de session.
// - « cache » de React : UN client par requête, partagé par les composants de cette requête, jamais entre deux
//   requêtes (il porte les cookies d'une seule personne).
// - Écrire un cookie depuis un composant serveur est interdit par Next.js : on l'ignore alors, car le proxy
//   (lib/supabase/proxy.ts) a déjà rafraîchi la session avant la page. Dans une Server Action, l'écriture marche.
export const getServerSupabase = cache(async (): Promise<SessionClient | null> => {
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
    // V02-16 : la signature du navigateur, pour que « Mes appareils » reconnaisse l'appareil
    { secure: !isLocalHost(host), userAgent: entetes.get("user-agent") },
  );
});
