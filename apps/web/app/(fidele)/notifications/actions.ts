"use server";

import { notificationIdSchema } from "@kairo/core";
import { erreurDeLaBase, type EtatAction } from "../../../lib/admin/etat-action";
import { getCurrentCommunity } from "../../../lib/community";
import { journaliserErreur } from "../../../lib/journal";
import { getServerSupabase } from "../../../lib/supabase/server";

// V06-04 · Marquer une notification comme lue, ou toutes. La base décide (la sienne seulement) ; la première date de
// lecture est gardée.
export async function marquerLue(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = notificationIdSchema.safeParse(formulaire.get("notificationId"));
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("mark_notification_read", { p_notification: saisie.data });
  if (error !== null) {
    journaliserErreur("notifications.lecture_refusee", error, "mark_notification_read");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

// Sans paramètre : l'état précédent et le formulaire (vide) ne servent pas
export async function toutMarquerLu(): Promise<EtatAction> {
  const [supabase, communaute] = await Promise.all([getServerSupabase(), getCurrentCommunity()]);
  if (supabase === null || communaute === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("mark_all_notifications_read", {
    p_community: communaute.id,
  });
  if (error !== null) {
    journaliserErreur("notifications.tout_lu_refuse", error, "mark_all_notifications_read");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}
