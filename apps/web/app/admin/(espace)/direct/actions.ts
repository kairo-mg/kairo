"use server";

import { livePlatformIdSchema, livePlatformSchema, startLiveSchema } from "@kairo/core";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { erreurDeLaBase, type EtatAction } from "../../../../lib/admin/etat-action";
import { journaliserErreur } from "../../../../lib/journal";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { lancerFilePush } from "../../../../lib/push/lancer";

// V06-11 · « Lancer le direct » (planche « media ») et les plateformes du direct (planche « parametres », décision 21 :
// saisies par l'église, jamais par la console). Formulaires validés par Zod (règle 4) ; la base décide (équipe média,
// pasteur ou super admin, aal2, module Direct) et envoie la notification à tous (V06-12). Jamais de redirection.

async function contexte() {
  const [acces, supabase] = await Promise.all([verifierAccesAdmin(), getServerSupabase()]);
  if (!acces.ok || supabase === null) return null;
  return { eglise: acces.eglise.id, supabase };
}

export async function enregistrerPlateforme(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = livePlatformSchema.safeParse({
    id: formulaire.get("id") || undefined,
    nom: formulaire.get("nom"),
    lien: formulaire.get("lien"),
    position: formulaire.get("position") || undefined,
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const ctx = await contexte();
  if (ctx === null) return { etat: "erreur", erreur: "refus" };
  const { error } = await ctx.supabase.rpc("save_live_platform", {
    p_church: ctx.eglise,
    p_name: saisie.data.nom,
    p_url: saisie.data.lien,
    p_position: saisie.data.position,
    p_id: saisie.data.id,
  });
  if (error !== null) {
    journaliserErreur("direct.plateforme_refusee", error, "save_live_platform");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

export async function retirerPlateforme(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const id = livePlatformIdSchema.safeParse(formulaire.get("id"));
  if (!id.success) return { etat: "erreur", erreur: "formulaire" };
  const ctx = await contexte();
  if (ctx === null) return { etat: "erreur", erreur: "refus" };
  const { error } = await ctx.supabase.rpc("archive_live_platform", { p_id: id.data });
  if (error !== null) {
    journaliserErreur("direct.retrait_refuse", error, "archive_live_platform");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

export async function lancerDirect(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = startLiveSchema.safeParse({ plateformes: formulaire.getAll("plateformes") });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const ctx = await contexte();
  if (ctx === null) return { etat: "erreur", erreur: "refus" };
  const { error } = await ctx.supabase.rpc("start_live", {
    p_church: ctx.eglise,
    p_platforms: saisie.data.plateformes,
  });
  if (error !== null) {
    journaliserErreur("direct.lancement_refuse", error, "start_live");
    return erreurDeLaBase(error.code);
  }
  // V06-18 · Les notifications du direct partent sur les téléphones tout de suite, après la réponse
  lancerFilePush();
  return { etat: "fait" };
}

export async function arreterDirect(): Promise<EtatAction> {
  const ctx = await contexte();
  if (ctx === null) return { etat: "erreur", erreur: "refus" };
  const { error } = await ctx.supabase.rpc("end_live", { p_church: ctx.eglise });
  if (error !== null) {
    journaliserErreur("direct.arret_refuse", error, "end_live");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}
