"use server";

import { tribeAssignSchema } from "@kairo/core";
import { erreurDeLaBase, type EtatAction } from "../../../../lib/admin/etat-action";
import { journaliserErreur } from "../../../../lib/journal";
import { getServerSupabase } from "../../../../lib/supabase/server";

// V03-12 · Assigner une tribu (ou aucune) à une personne. La base décide (assign_tribe : accueil, pasteur ou super admin
// de son église, aal2 ; tribu de la même église ; une seule tribu active, l'historique reste ; journalisé).
export async function assignerTribu(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = tribeAssignSchema.safeParse({
    membershipId: formulaire.get("membershipId"),
    tribu: formulaire.get("tribu"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("assign_tribe", {
    p_membership: saisie.data.membershipId,
    // « Aucune tribu » : null. Les types générés ne savent pas qu'un paramètre de fonction SQL peut être nul
    p_tribe: saisie.data.tribu as string,
  });
  if (error !== null) {
    journaliserErreur("fideles.tribu_refusee", error, "assign_tribe");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}
