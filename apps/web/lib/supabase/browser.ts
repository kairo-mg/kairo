import type { DbConfig } from "@kairo/core";
import { createDbClient, type DbClient } from "@kairo/db";

// Le client Supabase du NAVIGATEUR (V02-01), pour les composants client.
//
// Il n'a PAS de session, volontairement : les cookies de session sont HttpOnly (packages/db/src/session.ts), donc
// le JavaScript de la page ne peut pas lire le jeton, et une faille XSS ne peut pas le voler. Tout ce qui demande
// d'être connecté passe par le serveur (Server Actions, composants serveur). Ce client ne sert qu'aux lectures
// publiques, avec la clé publique, sous la RLS.
//
// La configuration (adresse et clé PUBLIQUE de la cellule) est donnée par un composant serveur, qui l'obtient par
// getCellConfig (packages/core, règle 9) : aucune adresse n'est écrite dans un composant client.
export function createBrowserSupabase(config: DbConfig): DbClient {
  return createDbClient(config.url, config.publishableKey);
}
