"use server";

import { membershipIdSchema } from "@kairo/core";
import { erreurDeLaBase, type EtatAction } from "../../../../lib/admin/etat-action";
import { journaliserErreur } from "../../../../lib/journal";
import { getServerSupabase } from "../../../../lib/supabase/server";

// V05-05 · « Clore le suivi » d'une absence. La base décide (close_absence_alert : module Suivi pastoral, session
// active, aal2, pasteur ou responsable de la tribu de la personne) et journalise (audit des alertes).
export async function cloreSuivi(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = membershipIdSchema.safeParse(formulaire.get("membershipId"));
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("close_absence_alert", { p_membership: saisie.data });
  if (error !== null) {
    journaliserErreur("suivi.cloture_refusee", error, "close_absence_alert");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}
