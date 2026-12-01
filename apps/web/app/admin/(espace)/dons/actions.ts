"use server";

import {
  donationOptionArchiveSchema,
  donationOptionSchema,
  donIdSchema,
  donNominatifSchema,
  quetesSchema,
  donCorrectionSchema,
} from "@kairo/core";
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

// V07-04 · Les quêtes d'un culte : un montant par catégorie (« montant:<catégorie> », cases vides ignorées), un mode.
// La base enregistre tout ou rien, à la date du culte, et seul le trésorier le peut.
export async function enregistrerQuetes(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const lignes = [...formulaire.entries()]
    .filter(([cle, valeur]) => cle.startsWith("montant:") && String(valeur).trim() !== "")
    .map(([cle, valeur]) => ({
      categoryId: cle.slice("montant:".length),
      montant: String(valeur),
    }));
  const saisie = quetesSchema.safeParse({
    serviceId: formulaire.get("serviceId"),
    methodId: formulaire.get("methodId"),
    lignes,
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const ctx = await contexte();
  if (ctx === null) return { etat: "erreur", erreur: "refus" };
  const { error } = await ctx.supabase.rpc("record_offerings", {
    p_church: ctx.eglise,
    p_service: saisie.data.serviceId,
    p_method: saisie.data.methodId,
    p_items: saisie.data.lignes.map((l) => ({ category: l.categoryId, amount_cents: l.montant })),
  });
  if (error !== null) {
    journaliserErreur("dons.quetes_refusees", error, "record_offerings");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

// V07-04 · Un don nominatif (règle 6) : le trésorier seulement ; jamais le nom ni le montant dans le journal
export async function enregistrerDonNominatif(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = donNominatifSchema.safeParse({
    personId: formulaire.get("personId"),
    categoryId: formulaire.get("categoryId"),
    methodId: formulaire.get("methodId"),
    montant: formulaire.get("montant"),
    date: formulaire.get("date"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const ctx = await contexte();
  if (ctx === null) return { etat: "erreur", erreur: "refus" };
  const { error } = await ctx.supabase.rpc("record_donation", {
    p_church: ctx.eglise,
    p_category: saisie.data.categoryId,
    p_method: saisie.data.methodId,
    p_amount_cents: saisie.data.montant,
    p_donated_on: saisie.data.date,
    p_person: saisie.data.personId,
  });
  if (error !== null) {
    journaliserErreur("dons.nominatif_refuse", error, "record_donation");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

// Retirer un don saisi par erreur : archivé (règle 5), le trésorier seulement
export async function retirerDon(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const id = donIdSchema.safeParse(formulaire.get("id"));
  if (!id.success) return { etat: "erreur", erreur: "formulaire" };
  const ctx = await contexte();
  if (ctx === null) return { etat: "erreur", erreur: "refus" };
  const { error } = await ctx.supabase.rpc("archive_donation", { p_id: id.data });
  if (error !== null) {
    journaliserErreur("dons.retrait_don_refuse", error, "archive_donation");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

// Lot H2 · Corriger un don (correct_donation : le trésorier, par update_donation qui revérifie tout ; journalisé). Le
// culte et le donateur du don restent les mêmes.
export async function corrigerDon(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = donCorrectionSchema.safeParse({
    id: formulaire.get("id"),
    categoryId: formulaire.get("categoryId"),
    methodId: formulaire.get("methodId"),
    montant: formulaire.get("montant"),
    date: formulaire.get("date"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const ctx = await contexte();
  if (ctx === null) return { etat: "erreur", erreur: "refus" };
  const { error } = await ctx.supabase.rpc("correct_donation", {
    p_id: saisie.data.id,
    p_category: saisie.data.categoryId,
    p_method: saisie.data.methodId,
    p_amount_cents: saisie.data.montant,
    p_donated_on: saisie.data.date,
  });
  if (error !== null) {
    journaliserErreur("dons.correction_refusee", error, "correct_donation");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}
