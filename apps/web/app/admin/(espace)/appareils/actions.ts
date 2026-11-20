"use server";

import { sessionIdSchema } from "@kairo/core";
import { journaliserErreur } from "../../../../lib/journal";
import { getServerSupabase } from "../../../../lib/supabase/server";

// V02-16 · Déconnecter un de ses autres appareils, ou tous les autres. La base vérifie tout (revoke_my_session : ses
// sessions seulement, jamais celle-ci, aal2) ; « tous les autres » passe par Supabase Auth (portée « others »).
// Jamais de redirection : l'écran recharge ses données (router.refresh), voir V02-07.
export type EtatAppareil =
  { etat: "pret" } | { etat: "fait" } | { etat: "erreur"; erreur: "formulaire" | "technique" };

export async function deconnecterAppareil(
  _precedent: EtatAppareil,
  formulaire: FormData,
): Promise<EtatAppareil> {
  const session = sessionIdSchema.safeParse(formulaire.get("sessionId"));
  if (!session.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("revoke_my_session", { p_session: session.data });
  if (error !== null) {
    journaliserErreur("appareils.deconnexion_refusee", error, "revoke_my_session");
    return { etat: "erreur", erreur: "technique" };
  }
  return { etat: "fait" };
}

export async function deconnecterLesAutres(): Promise<EtatAppareil> {
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.auth.signOut({ scope: "others" });
  if (error !== null) {
    journaliserErreur("appareils.deconnexion_autres_refusee", error, "signOut");
    return { etat: "erreur", erreur: "technique" };
  }
  return { etat: "fait" };
}
