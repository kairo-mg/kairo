"use server";

import {
  estAdresseInterne,
  departmentRemoveSchema,
  ficheEditionSchema,
  foyerEnfantSchema,
  foyerResponsableSchema,
  foyerRetraitSchema,
} from "@kairo/core";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { erreurDeLaBase, type EtatAction } from "../../../../lib/admin/etat-action";
import { journaliser, journaliserErreur } from "../../../../lib/journal";
import { createAdminClient } from "../../../../lib/supabase/admin";
import { getServerSupabase } from "../../../../lib/supabase/server";

// Lot H1 · Corriger la fiche d'un fidèle et son foyer. Zod lit le formulaire (règle 4) ; la base décide de tout
// (admin_update_person, admin_*_household : rôle et session, église ACTIVE, compte, doublon, fiche archivée) et
// journalise. L'église est celle du sélecteur (getActiveChurchAuthority), jamais une valeur du formulaire.
async function contexte() {
  const [supabase, autorite] = await Promise.all([getServerSupabase(), getActiveChurchAuthority()]);
  return supabase === null || autorite === null ? null : { supabase, eglise: autorite.eglise.id };
}

export async function modifierFicheAdmin(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = ficheEditionSchema.safeParse({
    membershipId: formulaire.get("membershipId"),
    firstName: formulaire.get("firstName"),
    lastName: formulaire.get("lastName"),
    phone: formulaire.get("phone") ?? "",
    email: formulaire.get("email") ?? "",
    prive: formulaire.get("prive") ?? undefined,
    sex: formulaire.get("sex") ?? undefined,
    birthDate: formulaire.get("birthDate") ?? undefined,
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const ctx = await contexte();
  if (ctx === null) return { etat: "erreur", erreur: "technique" };
  const f = saisie.data;
  const { error } = await ctx.supabase.rpc("admin_update_person", {
    p_church: ctx.eglise,
    p_membership: f.membershipId,
    p_first_name: f.firstName,
    p_last_name: f.lastName,
    // Les types générés ne savent pas qu'un paramètre de fonction SQL peut être nul (vide : effacé)
    p_phone: f.phone as string,
    p_email: f.email as string,
    p_private: f.prive,
    ...(f.prive ? { p_sex: f.sex as string, p_birth_date: f.birthDate as string } : {}),
  });
  if (error !== null) {
    journaliserErreur("fideles.fiche_modification_refusee", error, "admin_update_person");
    return erreurDeLaBase(error.code);
  }
  if (f.email) return reporterCourrielSurLeCompte(f.membershipId, ctx.eglise, f.email);
  return { etat: "fait" };
}

// Décision 35 · L'accueil AJOUTE un courriel à une personne inscrite avec un téléphone seulement (mot de passe oublié,
// ou pour recevoir les annonces). La base vient de l'accepter (admin_update_person : rôle, session, et seulement pour un
// compte à l'adresse interne). La clé secrète (règle 3, justifiée : le courriel d'un compte ne s'écrit qu'ainsi) le
// reporte sur le compte, « à confirmer » : la personne se connecte ensuite avec un code reçu à cette adresse. Un compte
// qui a déjà un vrai courriel n'est jamais touché.
async function reporterCourrielSurLeCompte(
  membershipId: string,
  eglise: string,
  email: string,
): Promise<EtatAction> {
  try {
    const communaute = await getCurrentCommunity();
    if (communaute === null) return { etat: "erreur", erreur: "technique" };
    const admin = createAdminClient(communaute.cell);
    // Jamais de lecture directe des tables avec la clé secrète : en production, service_role n'y a aucun droit (même
    // piège que la PR 162). La fonction rend seulement le compte de la fiche, si elle porte déjà ce courriel.
    const { data: utilisateur, error: erreurCompte } = await admin.rpc(
      "account_for_membership_email",
      { p_church: eglise, p_membership: membershipId, p_email: email },
    );
    if (erreurCompte !== null) {
      journaliserErreur(
        "fideles.courriel_compte_refuse",
        erreurCompte,
        "account_for_membership_email",
      );
      return { etat: "erreur", erreur: "technique" };
    }
    if (!utilisateur) return { etat: "fait" };
    const { data: compte } = await admin.auth.admin.getUserById(utilisateur);
    if (!estAdresseInterne(compte.user?.email)) return { etat: "fait" };
    const { error } = await admin.auth.admin.updateUserById(utilisateur, {
      email,
      email_confirm: true,
      app_metadata: { adresse_a_confirmer: true },
    });
    if (error !== null) {
      journaliser("fideles.courriel_compte_refuse", error);
      return { etat: "erreur", erreur: error.code === "email_exists" ? "deja" : "technique" };
    }
    return { etat: "fait" };
  } catch {
    journaliser("fideles.courriel_compte_refuse", "exception");
    return { etat: "erreur", erreur: "technique" };
  }
}

export async function creerFoyer(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = foyerResponsableSchema.safeParse({ membershipId: formulaire.get("membershipId") });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const ctx = await contexte();
  if (ctx === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await ctx.supabase.rpc("admin_create_household", {
    p_church: ctx.eglise,
    p_membership: saisie.data.membershipId,
  });
  if (error !== null) {
    journaliserErreur("fideles.foyer_creation_refusee", error, "admin_create_household");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

export async function ajouterEnfantAuFoyer(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = foyerEnfantSchema.safeParse({
    membershipId: formulaire.get("membershipId"),
    enfant: formulaire.get("enfant"),
    accord: formulaire.get("accord"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const ctx = await contexte();
  if (ctx === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await ctx.supabase.rpc("admin_add_household_child", {
    p_church: ctx.eglise,
    p_responsible_membership: saisie.data.membershipId,
    p_child_membership: saisie.data.enfant,
    p_consent: true,
  });
  if (error !== null) {
    journaliserErreur("fideles.foyer_ajout_refuse", error, "admin_add_household_child");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

export async function retirerDuFoyer(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = foyerRetraitSchema.safeParse({
    membershipId: formulaire.get("membershipId"),
    ligne: formulaire.get("ligne"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const ctx = await contexte();
  if (ctx === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await ctx.supabase.rpc("admin_remove_household_member", {
    p_church: ctx.eglise,
    p_member: saisie.data.ligne,
  });
  if (error !== null) {
    journaliserErreur("fideles.foyer_retrait_refuse", error, "admin_remove_household_member");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

export async function dissoudreFoyer(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = foyerResponsableSchema.safeParse({ membershipId: formulaire.get("membershipId") });
  if (!saisie.success || formulaire.get("confirmation") !== "oui")
    return { etat: "erreur", erreur: "formulaire" };
  const ctx = await contexte();
  if (ctx === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await ctx.supabase.rpc("admin_archive_household", {
    p_church: ctx.eglise,
    p_responsible_membership: saisie.data.membershipId,
  });
  if (error !== null) {
    journaliserErreur("fideles.foyer_dissolution_refusee", error, "admin_archive_household");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

// Lot H2 · Retirer la personne d'un département (remove_department_member : le responsable de ce département, le pasteur,
// le super admin ; la ligne passe à « parti », l'historique reste)
export async function retirerDuDepartement(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = departmentRemoveSchema.safeParse({
    membershipId: formulaire.get("membershipId"),
    departement: formulaire.get("departement"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("remove_department_member", {
    p_membership: saisie.data.membershipId,
    p_department: saisie.data.departement,
  });
  if (error !== null) {
    journaliserErreur("fideles.departement_retrait_refuse", error, "remove_department_member");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}
