"use server";

import { donationOptionArchiveSchema, donationOptionSchema } from "@kairo/core";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { erreurDeLaBase, type EtatAction } from "../../../../lib/admin/etat-action";
import { journaliserErreur } from "../../../../lib/journal";
import { getServerSupabase } from "../../../../lib/supabase/server";

// V07-01 · Les catégories de dons et les modes de paiement de l'église (décision 21 : saisis par l'église, jamais par la
// console). Zod d'abord (règle 4) ; la base décide (trésorier, pasteur ou super admin, aal2, module Dons). Retirer
// archive : les dons passés gardent leur catégorie. Jamais de redirection.
async function contexte() {
  const [acces, supabase] = await Promise.all([verifierAccesAdmin(), getServerSupabase()]);
  if (!acces.ok || supabase === null) return null;
  return { eglise: acces.eglise.id, supabase };
}

export async function enregistrerOption(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = donationOptionSchema.safeParse({
    kind: formulaire.get("kind"),
    nom: formulaire.get("nom"),
    position: formulaire.get("position") || undefined,
    id: formulaire.get("id") || undefined,
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const ctx = await contexte();
  if (ctx === null) return { etat: "erreur", erreur: "refus" };
  const { error } = await ctx.supabase.rpc("save_donation_option", {
    p_church: ctx.eglise,
    p_kind: saisie.data.kind,
    p_name: saisie.data.nom,
    p_position: saisie.data.position,
    p_id: saisie.data.id,
  });
  if (error !== null) {
    journaliserErreur("dons.option_refusee", error, "save_donation_option");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

export async function retirerOption(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = donationOptionArchiveSchema.safeParse({
    kind: formulaire.get("kind"),
    id: formulaire.get("id"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const ctx = await contexte();
  if (ctx === null) return { etat: "erreur", erreur: "refus" };
  const { error } = await ctx.supabase.rpc("archive_donation_option", {
    p_church: ctx.eglise,
    p_kind: saisie.data.kind,
    p_id: saisie.data.id,
  });
  if (error !== null) {
    journaliserErreur("dons.retrait_refuse", error, "archive_donation_option");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}
