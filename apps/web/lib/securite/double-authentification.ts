import { hashRecoveryCode } from "@kairo/core";
import { createAdminClient } from "../supabase/admin";

// V02-11 · « J'ai perdu mon téléphone » : un code de secours remplace UNE fois le code de l'application.
// Clé secrète (troisième usage justifié, voir lib/supabase/admin.ts et tests/cle-secrete.test.ts) :
//   - consommer le code (la base le date « utilisé » ; il ne servira plus) ;
//   - supprimer l'ancien TOTP du compte (le téléphone perdu) : la personne doit en configurer un nouveau tout de suite,
//     et elle reçoit une nouvelle série de codes.
// Toute erreur est levée : l'appelant refuse alors la connexion.

export async function consommerCodeDeSecours(
  cellule: string,
  utilisateur: string,
  code: string,
): Promise<boolean> {
  const { data, error } = await createAdminClient(cellule).rpc("consume_recovery_code", {
    p_user: utilisateur,
    p_code_hash: await hashRecoveryCode(code),
  });
  if (error !== null) throw new Error(`Code de secours : vérification impossible (${error.code})`);
  return data === true;
}

export async function supprimerLesTotp(cellule: string, utilisateur: string): Promise<void> {
  const admin = createAdminClient(cellule);
  const { data, error } = await admin.auth.admin.mfa.listFactors({ userId: utilisateur });
  if (error !== null)
    throw new Error(`Double authentification : lecture impossible (${error.code})`);
  for (const facteur of data.factors) {
    if (facteur.factor_type !== "totp") continue;
    const suppression = await admin.auth.admin.mfa.deleteFactor({
      userId: utilisateur,
      id: facteur.id,
    });
    if (suppression.error !== null) {
      throw new Error(
        `Double authentification : suppression impossible (${suppression.error.code})`,
      );
    }
  }
}
