"use server";

import { churchSettingsSchema, membershipRequirementsSchema } from "@kairo/core";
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

// Qui peut demander à rejoindre un département (planche « statuts »). update_church_settings enregistre les trois
// réglages ensemble : les deux autres (seuil d'absence, conservation des notes) sont relus ici, inchangés.
export async function enregistrerAdhesion(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = churchSettingsSchema
    .pick({ deptJoinPolicy: true })
    .safeParse({ deptJoinPolicy: formulaire.get("politique") });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const [autorite, supabase] = await Promise.all([getActiveChurchAuthority(), getServerSupabase()]);
  if (autorite === null || supabase === null) return { etat: "erreur", erreur: "technique" };
  const { data: actuels, error: lecture } = await supabase
    .from("church_settings")
    .select("absence_threshold, notes_retention_years")
    .eq("church_id", autorite.eglise.id)
    .maybeSingle();
  if (lecture !== null || actuels === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("update_church_settings", {
    p_church: autorite.eglise.id,
    p_absence_threshold: actuels.absence_threshold,
    p_dept_join_policy: saisie.data.deptJoinPolicy,
    p_notes_retention_years: actuels.notes_retention_years,
  });
  if (error !== null) {
    journaliserErreur("statuts.adhesion_refusee", error, "update_church_settings");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}
