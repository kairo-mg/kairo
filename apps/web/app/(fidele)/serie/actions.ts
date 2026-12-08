"use server";

import { pauseSerieSchema, reprendreSerieSchema } from "@kairo/core";
import { erreurDeLaBase, type EtatAction } from "../../../lib/admin/etat-action";
import { journaliserErreur } from "../../../lib/journal";
import { getServerSupabase } from "../../../lib/supabase/server";

// V06-21 · Mettre sa série en pause pour un voyage, puis la reprendre. La base décide : la personne connectée seulement,
// module Série actif, pauses ouvertes par l'église, durée maximale, une pause à la fois, jamais dans le passé.
export async function mettreEnPause(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = pauseSerieSchema.safeParse({
    churchId: formulaire.get("churchId"),
    jusquau: formulaire.get("jusquau"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("pause_my_streak", {
    p_church: saisie.data.churchId,
    p_until: saisie.data.jusquau,
  });
  if (error !== null) {
    journaliserErreur("serie.pause_refusee", error, "pause_my_streak");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

export async function reprendre(_precedent: EtatAction, formulaire: FormData): Promise<EtatAction> {
  const saisie = reprendreSerieSchema.safeParse({ churchId: formulaire.get("churchId") });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("resume_my_streak", { p_church: saisie.data.churchId });
  if (error !== null) {
    journaliserErreur("serie.reprise_refusee", error, "resume_my_streak");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}
