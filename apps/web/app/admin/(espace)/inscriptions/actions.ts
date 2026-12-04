"use server";

import { originFromHost, registrationRequestReviewSchema } from "@kairo/core";
import { headers } from "next/headers";
import { erreurDeLaBase, type EtatAction } from "../../../../lib/admin/etat-action";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { journaliserErreur } from "../../../../lib/journal";
import { activerDemande } from "../../../../lib/registration-requests";
import { getServerSupabase } from "../../../../lib/supabase/server";

// Décision 36 · L'accueil valide ou refuse une demande d'inscription faite par le QR imprimé. La BASE décide
// (review_registration_request : accueil, pasteur, super admin de l'église de la demande, session active) et crée la
// fiche par le même chemin qu'une inscription. Avec un courriel, le serveur relie ensuite le compte (lib).
export async function deciderInscription(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = registrationRequestReviewSchema.safeParse({
    requestId: formulaire.get("requestId"),
    decision: formulaire.get("decision"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const [autorite, communaute, supabase, entetes] = await Promise.all([
    getActiveChurchAuthority(),
    getCurrentCommunity(),
    getServerSupabase(),
    headers(),
  ]);
  if (autorite === null || communaute === null || supabase === null)
    return { etat: "erreur", erreur: "refus" };
  // La RLS limite la lecture ; ce contrôle rattache aussi la décision à l'église ACTIVE
  const { data: demande } = await supabase
    .from("registration_requests")
    .select("church_id")
    .eq("id", saisie.data.requestId)
    .maybeSingle();
  if (demande?.church_id !== autorite.eglise.id) return { etat: "erreur", erreur: "refus" };

  const { data, error } = await supabase.rpc("review_registration_request", {
    p_request: saisie.data.requestId,
    p_approve: saisie.data.decision === "valider",
  });
  if (error !== null) {
    journaliserErreur(
      "demandes_inscription.decision_refusee",
      error,
      "review_registration_request",
    );
    return error.code === "23514" ? { etat: "erreur", erreur: "deja" } : erreurDeLaBase(error.code);
  }
  const resultat = data?.[0];
  if (resultat?.email && !resultat.deja && resultat.membership_id) {
    const ok = await activerDemande(
      communaute.cell,
      communaute.id,
      saisie.data.requestId,
      resultat.email,
      originFromHost(entetes.get("host")),
    );
    if (!ok) return { etat: "erreur", erreur: "technique" };
  }
  return { etat: "fait" };
}
