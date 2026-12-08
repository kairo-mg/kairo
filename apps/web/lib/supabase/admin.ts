import { getCellConfig } from "@kairo/core";
import { createDbClient, type DbClient } from "@kairo/db";

// ⚠️ CLÉ SECRÈTE (SUPABASE_SECRET_KEY) : elle CONTOURNE LA RLS. SERVEUR SEULEMENT (règle 3).
//
// Un seul usage, justifié (V02-10) : à l'activation d'un compte invité, créer le compte Supabase Auth de la personne,
// ou donner un mot de passe à son compte existant. L'inscription libre est fermée (décision 19, enable_signup = false) :
// aucune clé publique ne peut créer de compte. On le fait seulement APRÈS avoir vérifié le jeton de l'invitation.
// Ensuite, tout se fait avec la session de la personne (clé publique, RLS) : la fiche, l'appartenance et le rôle sont
// créés par accept_invitation, qui exige la double authentification.
//
// V06-07 · Autre usage justifié : la file des courriels d'un message de l'église, APRÈS que la base a accepté l'envoi
// avec la session de l'auteur (send_message). La clé ne sert qu'à prendre les lots de CE message et à noter leur état
// (claim_message_emails, finish_message_emails, réservées à la clé secrète).
//
// Ne jamais importer ce fichier dans un composant client (un test le vérifie : tests/cle-secrete.test.ts).
// Au pilote, une seule cellule a sa clé secrète (ca-central). Une autre cellule aura sa variable (2027).
export function createAdminClient(region: string): DbClient {
  if (typeof window !== "undefined") {
    throw new Error("La clé secrète ne s'utilise jamais dans le navigateur (règle 3)");
  }
  const cle = process.env.SUPABASE_SECRET_KEY;
  if (!cle) throw new Error("Configuration invalide : SUPABASE_SECRET_KEY est manquante");
  if (region !== "ca-central") {
    throw new Error(`Clé secrète non configurée pour la cellule ${region}`);
  }
  // Règle 9 : l'adresse de la cellule vient de packages/core
  return createDbClient(getCellConfig(region).url, cle);
}
