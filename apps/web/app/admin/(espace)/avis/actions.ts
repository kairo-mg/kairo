"use server";

import { avisSchema, triAvisSchema } from "@kairo/core";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { erreurDeLaBase, type EtatAction } from "../../../../lib/admin/etat-action";
import { journaliserErreur } from "../../../../lib/journal";
import { getServerSupabase } from "../../../../lib/supabase/server";

// V08-02 · Un responsable envoie un retour à l'église ACTIVE ; le super admin trie (la base revérifie : has_role aal2).
export async function envoyerAvisAdmin(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = avisSchema.safeParse({
    page: formulaire.get("page"),
    message: formulaire.get("message"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const [acces, supabase] = await Promise.all([verifierAccesAdmin(), getServerSupabase()]);
  if (!acces.ok || supabase === null) return { etat: "erreur", erreur: "refus" };
  const { error } = await supabase.rpc("submit_feedback", {
    p_church: acces.eglise.id,
    p_page: saisie.data.page,
    p_message: saisie.data.message,
  });
  if (error !== null) {
    journaliserErreur("avis.envoi_refuse", error, "submit_feedback");
    return error.code === "54000" ? { etat: "erreur", erreur: "deja" } : erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

export async function trierAvis(_precedent: EtatAction, formulaire: FormData): Promise<EtatAction> {
  const saisie = triAvisSchema.safeParse({
    feedbackId: formulaire.get("feedbackId"),
    severity: formulaire.get("severity"),
    done: formulaire.get("done"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const [acces, supabase] = await Promise.all([verifierAccesAdmin(), getServerSupabase()]);
  if (!acces.ok || supabase === null || !acces.eglise.isSuperAdmin)
    return { etat: "erreur", erreur: "refus" };
  const { error } = await supabase.rpc("triage_feedback", {
    p_feedback: saisie.data.feedbackId,
    p_severity: saisie.data.severity,
    p_done: saisie.data.done,
  });
  if (error !== null) {
    journaliserErreur("avis.tri_refuse", error, "triage_feedback");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}
