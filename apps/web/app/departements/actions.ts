"use server";

import { departmentIdSchema } from "@kairo/core";
import { erreurDeLaBase, type EtatAction } from "../../lib/admin/etat-action";
import { journaliserErreur } from "../../lib/journal";
import { getServerSupabase } from "../../lib/supabase/server";

// V03-11 · Côté fidèle : demander à rejoindre un département, ou le quitter (retirer sa demande). La base décide
// (request_department : la politique d'adhésion de l'église, d'après son statut ; leave_department : les siennes).
export async function demanderDepartement(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  return appeler("request_department", formulaire);
}

export async function quitterDepartement(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  return appeler("leave_department", formulaire);
}

async function appeler(
  fonction: "request_department" | "leave_department",
  formulaire: FormData,
): Promise<EtatAction> {
  const departement = departmentIdSchema.safeParse(formulaire.get("departmentId"));
  if (!departement.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc(fonction, { p_department: departement.data });
  if (error !== null) {
    journaliserErreur("adhesions.demande_refusee", error, fonction);
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}
