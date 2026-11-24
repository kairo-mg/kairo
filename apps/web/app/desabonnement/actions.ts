"use server";

import { unsubscribeTokenSchema } from "@kairo/core";
import { journaliser } from "../../lib/journal";
import { getServerSupabase } from "../../lib/supabase/server";

// V06-08 · Le désabonnement depuis le lien d'un courriel (LCAP), SANS se connecter : la base vérifie la signature du lien
// et ne fait qu'une chose, retirer le consentement de cette appartenance. Le jeton n'est jamais journalisé.
export type EtatDesabonnement =
  { etat: "pret" } | { etat: "fait"; eglise: string } | { etat: "invalide" };

export async function seDesabonner(
  _precedent: EtatDesabonnement,
  formulaire: FormData,
): Promise<EtatDesabonnement> {
  const jeton = unsubscribeTokenSchema.safeParse(formulaire.get("jeton"));
  if (!jeton.success) return { etat: "invalide" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "invalide" };
  const { data, error } = await supabase.rpc("unsubscribe_email_announcements", {
    p_token: jeton.data,
  });
  if (error !== null) journaliser("desabonnement.refuse", error);
  return typeof data === "string" && data !== ""
    ? { etat: "fait", eglise: data }
    : { etat: "invalide" };
}
