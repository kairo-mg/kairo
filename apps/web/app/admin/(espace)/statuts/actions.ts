"use server";

import { membershipRequirementsSchema } from "@kairo/core";
import { erreurDeLaBase, type EtatAction } from "../../../../lib/admin/etat-action";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { journaliserErreur } from "../../../../lib/journal";
import { getServerSupabase } from "../../../../lib/supabase/server";

// V05-08 · Les étapes exigées pour devenir membre, dans l'église ACTIVE. La base décide (set_membership_requirements :
// super admin ou pasteur principal, aal2) ; l'église vient du serveur, jamais du formulaire.
export async function enregistrerEtapes(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = membershipRequirementsSchema.safeParse(formulaire.getAll("etapes"));
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const [autorite, supabase] = await Promise.all([getActiveChurchAuthority(), getServerSupabase()]);
  if (autorite === null || supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("set_membership_requirements", {
    p_church: autorite.eglise.id,
    p_keys: saisie.data,
  });
  if (error !== null) {
    journaliserErreur("statuts.etapes_refusees", error, "set_membership_requirements");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}
