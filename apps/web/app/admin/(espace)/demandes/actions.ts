"use server";

import { departmentDecisionSchema } from "@kairo/core";
import { erreurDeLaBase, type EtatAction } from "../../../../lib/admin/etat-action";
import { journaliserErreur } from "../../../../lib/journal";
import { getServerSupabase } from "../../../../lib/supabase/server";

// V03-11 · Accepter ou refuser une demande d'adhésion à un département. La base décide (decide_department_request : le
// responsable de CE département, ou le pasteur, ou le super admin ; aal2 ; jamais sa propre demande).
export async function deciderDemande(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = departmentDecisionSchema.safeParse({
    requestId: formulaire.get("requestId"),
    decision: formulaire.get("decision"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("decide_department_request", {
    p_request: saisie.data.requestId,
    p_accept: saisie.data.decision === "accepter",
  });
  if (error !== null) {
    journaliserErreur("adhesions.decision_refusee", error, "decide_department_request");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}
