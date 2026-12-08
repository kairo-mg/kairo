"use server";

import { messageEditSchema, messageWithdrawSchema } from "@kairo/core";
import { erreurDeLaBase, type EtatAction } from "../../../../lib/admin/etat-action";
import { journaliserErreur } from "../../../../lib/journal";
import { getServerSupabase } from "../../../../lib/supabase/server";

// Lot H2 · Corriger ou retirer une annonce envoyée. Zod lit le formulaire (règle 4) ; la base décide (l'auteur, encore
// autorisé à écrire à ce public, session active) et journalise. Un courriel déjà parti ne se rappelle pas : seule
// l'application montre la correction, ou ne montre plus l'annonce retirée.
export async function corrigerAnnonce(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = messageEditSchema.safeParse({
    messageId: formulaire.get("messageId"),
    titre: formulaire.get("titre"),
    texte: formulaire.get("texte"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("edit_sent_message", {
    p_message: saisie.data.messageId,
    p_title: saisie.data.titre,
    p_body: saisie.data.texte,
  });
  if (error !== null) {
    journaliserErreur("messages.correction_refusee", error, "edit_sent_message");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

export async function retirerAnnonce(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = messageWithdrawSchema.safeParse({
    messageId: formulaire.get("messageId"),
    confirmation: formulaire.get("confirmation"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("withdraw_message", { p_message: saisie.data.messageId });
  if (error !== null) {
    journaliserErreur("messages.retrait_refuse", error, "withdraw_message");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}
