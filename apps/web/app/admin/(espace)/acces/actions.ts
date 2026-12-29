"use server";

import { moduleToggleSchema } from "@kairo/core";
import { erreurDeLaBase, type EtatAction } from "../../../../lib/admin/etat-action";
import { getActiveChurch } from "../../../../lib/auth";
import { journaliserErreur } from "../../../../lib/journal";
import { getServerSupabase } from "../../../../lib/supabase/server";

// V03-13 · Activer ou désactiver un module de l'église ACTIVE. La base décide (set_church_module : super admin de
// l'église, aal2 ; module connu ; dépendances). Désactiver ne supprime aucune donnée.
export async function basculerModule(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = moduleToggleSchema.safeParse({
    key: formulaire.get("key"),
    // L'interrupteur envoie « non » puis, allumé, « oui » : la dernière valeur compte
    enabled: formulaire.getAll("enabled").at(-1),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const [supabase, eglise] = await Promise.all([getServerSupabase(), getActiveChurch()]);
  if (supabase === null || eglise === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("set_church_module", {
    p_church: eglise.id,
    p_key: saisie.data.key,
    p_enabled: saisie.data.enabled,
  });
  if (error !== null) {
    journaliserErreur("modules.bascule_refusee", error, "set_church_module");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}
