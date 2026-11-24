"use server";

import { emailAnnouncementsSchema } from "@kairo/core";
import { erreurDeLaBase, type EtatAction } from "../../lib/admin/etat-action";
import { journaliserErreur } from "../../lib/journal";
import { getServerSupabase } from "../../lib/supabase/server";

// V06-08 · « Recevoir les annonces par courriel » pour une église. La base décide (la sienne seulement, avec un courriel)
// et journalise le changement (la preuve du consentement, LCAP).
export async function changerCourriels(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = emailAnnouncementsSchema.safeParse({
    churchId: formulaire.get("churchId"),
    consent: formulaire.get("consent"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("set_my_email_announcements", {
    p_church: saisie.data.churchId,
    p_consent: saisie.data.consent,
  });
  if (error !== null) {
    journaliserErreur("moi.courriels_refuse", error, "set_my_email_announcements");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}
