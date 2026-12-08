"use server";

import { avisSchema } from "@kairo/core";
import { erreurDeLaBase, type EtatAction } from "../../../../lib/admin/etat-action";
import { getCurrentPerson } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { egliseDuFidele } from "../../../../lib/fidele";
import { journaliserErreur } from "../../../../lib/journal";
import { getServerSupabase } from "../../../../lib/supabase/server";

// V08-02 · Le fidèle envoie un retour à SON église. La base vérifie l'appartenance, la longueur et la limite de 20
// retours par jour (54000 : « deja », affiché comme « trop de retours aujourd'hui »).
export async function envoyerAvisFidele(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = avisSchema.safeParse({
    page: formulaire.get("page"),
    message: formulaire.get("message"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const [personne, supabase, communaute] = await Promise.all([
    getCurrentPerson(),
    getServerSupabase(),
    getCurrentCommunity(),
  ]);
  if (personne === null || supabase === null || communaute === null)
    return { etat: "erreur", erreur: "refus" };
  const eglise = await egliseDuFidele(supabase, communaute.id);
  if (eglise === null) return { etat: "erreur", erreur: "refus" };
  const { error } = await supabase.rpc("submit_feedback", {
    p_church: eglise,
    p_page: saisie.data.page,
    p_message: saisie.data.message,
  });
  if (error !== null) {
    journaliserErreur("avis.envoi_refuse", error, "submit_feedback");
    return error.code === "54000" ? { etat: "erreur", erreur: "deja" } : erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}
