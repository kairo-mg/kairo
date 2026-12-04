"use server";

import { generatePrintedCode } from "@kairo/core";
import { erreurDeLaBase, type EtatAction } from "../../../../lib/admin/etat-action";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { journaliserErreur } from "../../../../lib/journal";
import { getServerSupabase } from "../../../../lib/supabase/server";

// Décision 36 · Créer ou RÉGÉNÉRER le code imprimé de l'église ACTIVE (l'ancien ne mène plus nulle part). Le code est
// tiré par le serveur ; la base vérifie le rôle (pasteur, super admin) et la session active (rotate_church_public_code).
// Rien à valider dans le formulaire : il ne porte aucune donnée (règle 4 : l'église vient de la session, pas du client).
export async function regenererCodeImprime(): Promise<EtatAction> {
  const [autorite, supabase] = await Promise.all([getActiveChurchAuthority(), getServerSupabase()]);
  if (autorite === null || supabase === null) return { etat: "erreur", erreur: "refus" };
  const { error } = await supabase.rpc("rotate_church_public_code", {
    p_church: autorite.eglise.id,
    p_code: generatePrintedCode(),
  });
  if (error !== null) {
    journaliserErreur("qr.code_imprime_refuse", error, "rotate_church_public_code");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}
