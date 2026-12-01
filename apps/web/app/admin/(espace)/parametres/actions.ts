"use server";

import { churchSettingsSchema, membreFormationSchema } from "@kairo/core";
import { erreurDeLaBase, type EtatAction } from "../../../../lib/admin/etat-action";
import { getActiveChurch } from "../../../../lib/auth";
import { journaliserErreur } from "../../../../lib/journal";
import { getServerSupabase } from "../../../../lib/supabase/server";

// V03-14 · Enregistrer les réglages de l'église ACTIVE. Formulaire validé par Zod (règle 4) ; la base décide
// (update_church_settings : super admin ou pasteur principal ; la durée de conservation des notes, pasteur principal
// seulement, par un déclencheur). Jamais de redirection (V02-07).
export async function enregistrerReglages(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = churchSettingsSchema.safeParse({
    absenceThreshold: formulaire.get("absenceThreshold"),
    deptJoinPolicy: formulaire.get("deptJoinPolicy"),
    notesRetentionYears: formulaire.get("notesRetentionYears"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const [supabase, eglise] = await Promise.all([getServerSupabase(), getActiveChurch()]);
  if (supabase === null || eglise === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("update_church_settings", {
    p_church: eglise.id,
    p_absence_threshold: saisie.data.absenceThreshold,
    p_dept_join_policy: saisie.data.deptJoinPolicy,
    p_notes_retention_years: saisie.data.notesRetentionYears,
  });
  if (error !== null) {
    journaliserErreur("reglages.enregistrement_refuse", error, "update_church_settings");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

// V07-12 · Ajouter une personne de l'église réelle à l'équipe de formation (choix b : tout membre qui a un compte).
// Seulement depuis l'église de formation ACTIVE ; la base décide de tout (add_training_member : super admin de la
// formation, session active, aal2, personne d'une église réelle de la communauté avec un compte).
export async function ajouterMembreFormation(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = membreFormationSchema.safeParse({
    personne: formulaire.get("personne"),
    role: formulaire.get("role"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const [supabase, eglise] = await Promise.all([getServerSupabase(), getActiveChurch()]);
  if (supabase === null || eglise === null) return { etat: "erreur", erreur: "technique" };
  if (!eglise.isTraining || !eglise.isSuperAdmin) return { etat: "erreur", erreur: "refus" };
  const { error } = await supabase.rpc("add_training_member", {
    p_church: eglise.id,
    p_person: saisie.data.personne,
    p_role: saisie.data.role,
  });
  if (error !== null) {
    journaliserErreur("formation.ajout_refuse", error, "add_training_member");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}
