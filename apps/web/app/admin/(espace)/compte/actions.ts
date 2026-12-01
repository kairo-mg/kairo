"use server";

import {
  generateRecoveryCodes,
  hashRecoveryCode,
  loginCodeSchema,
  newPasswordSchema,
  profilSchema,
} from "@kairo/core";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { erreurDeLaBase, type EtatAction } from "../../../../lib/admin/etat-action";
import { getCurrentCommunity } from "../../../../lib/community";
import { journaliserErreur } from "../../../../lib/journal";
import { verifierCodeTotp } from "../../../../lib/securite/code-totp";
import { getServerSupabase } from "../../../../lib/supabase/server";

// Lot G2 · « Mon compte » dans l'administration. Zod lit chaque formulaire (règle 4). Le profil passe par la même
// fonction que « Moi » (update_my_profile) ; le mot de passe et les codes de secours exigent d'abord le code de
// l'application d'authentification (verifierCodeTotp : 5 essais au plus).
async function contexte() {
  const [acces, supabase, communaute] = await Promise.all([
    verifierAccesAdmin(),
    getServerSupabase(),
    getCurrentCommunity(),
  ]);
  if (!acces.ok || supabase === null || communaute === null) return null;
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email ?? null;
  return email === null ? null : { supabase, communaute, email };
}

export async function modifierMonProfil(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = profilSchema.safeParse({
    firstName: formulaire.get("firstName"),
    lastName: formulaire.get("lastName"),
    sex: "",
    birthDate: "",
    phone: formulaire.get("phone") ?? "",
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const ctx = await contexte();
  if (ctx === null) return { etat: "erreur", erreur: "technique" };
  const f = saisie.data;
  // update_my_profile remplace aussi le sexe et la date de naissance : on renvoie ceux de la fiche, tels quels (cet
  // écran ne les modifie pas ; « Moi » le fait)
  const acces = await verifierAccesAdmin();
  if (!acces.ok) return { etat: "erreur", erreur: "technique" };
  const { data: fiche, error: lecture } = await ctx.supabase.rpc("my_profile", {
    p_church: acces.eglise.id,
  });
  const actuelle = fiche?.[0];
  if (lecture !== null || actuelle === undefined) return { etat: "erreur", erreur: "technique" };
  const { error } = await ctx.supabase.rpc("update_my_profile", {
    p_community: ctx.communaute.id,
    p_first_name: f.firstName,
    p_last_name: f.lastName,
    p_phone: f.phone ?? undefined,
    ...(actuelle.sex ? { p_sex: actuelle.sex } : {}),
    ...(actuelle.birth_date ? { p_birth_date: actuelle.birth_date } : {}),
  });
  if (error !== null) {
    journaliserErreur("compte.profil_refuse", error, "update_my_profile");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

// Le résultat d'un changement protégé par le code : « refus » = code incorrect, « lie » = trop d'essais
function selonLeCode(resultat: "code" | "bloque" | "technique"): EtatAction {
  if (resultat === "code") return { etat: "erreur", erreur: "refus" };
  if (resultat === "bloque") return { etat: "erreur", erreur: "lie" };
  return { etat: "erreur", erreur: "technique" };
}

export async function changerMonMotDePasse(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const ctx = await contexte();
  if (ctx === null) return { etat: "erreur", erreur: "technique" };
  const code = loginCodeSchema.safeParse(formulaire.get("code"));
  const motDePasse = newPasswordSchema(ctx.email).safeParse({
    password: formulaire.get("password"),
    confirmation: formulaire.get("confirmation"),
  });
  if (!code.success || !motDePasse.success) return { etat: "erreur", erreur: "formulaire" };
  const verifie = await verifierCodeTotp(ctx.supabase, ctx.communaute.cell, ctx.email, code.data);
  if (verifie !== "ok") return selonLeCode(verifie);
  const { error } = await ctx.supabase.auth.updateUser({ password: motDePasse.data.password });
  if (error !== null) {
    journaliserErreur("compte.mot_de_passe_refuse", { code: error.code ?? "auth" }, "updateUser");
    return { etat: "erreur", erreur: "technique" };
  }
  return { etat: "fait" };
}

// Une nouvelle série de 10 codes de secours, montrés UNE fois ; l'ancienne est datée « remplacée » par la base
export type EtatCodesDeSecours =
  | { etat: "pret" }
  | { etat: "codes"; codes: string[] }
  | { etat: "erreur"; erreur: "formulaire" | "code" | "bloque" | "technique" };

export async function nouveauxCodesDeSecours(
  _precedent: EtatCodesDeSecours,
  formulaire: FormData,
): Promise<EtatCodesDeSecours> {
  const code = loginCodeSchema.safeParse(formulaire.get("code"));
  if (!code.success) return { etat: "erreur", erreur: "formulaire" };
  const ctx = await contexte();
  if (ctx === null) return { etat: "erreur", erreur: "technique" };
  const verifie = await verifierCodeTotp(ctx.supabase, ctx.communaute.cell, ctx.email, code.data);
  if (verifie !== "ok") return { etat: "erreur", erreur: verifie };
  const codes = generateRecoveryCodes();
  const { error } = await ctx.supabase.rpc("store_recovery_codes", {
    p_code_hashes: await Promise.all(codes.map(hashRecoveryCode)),
  });
  if (error !== null) {
    journaliserErreur("compte.codes_refuses", error, "store_recovery_codes");
    return { etat: "erreur", erreur: "technique" };
  }
  return { etat: "codes", codes };
}
