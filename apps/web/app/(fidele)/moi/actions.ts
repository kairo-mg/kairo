"use server";

import {
  anniversaireSchema,
  emailAnnouncementsSchema,
  enregistrerSchema,
  profilSchema,
  retirerEnregistreSchema,
} from "@kairo/core";
import { erreurDeLaBase, type EtatAction } from "../../../lib/admin/etat-action";
import { getAdresseAConfirmer } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { journaliserErreur } from "../../../lib/journal";
import { getServerSupabase } from "../../../lib/supabase/server";

// V06-08 · « Recevoir les annonces par courriel » pour une église. La base décide (la sienne seulement, avec un courriel)
// et journalise le changement (la preuve du consentement, LCAP).
export async function changerCourriels(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = emailAnnouncementsSchema.safeParse({
    churchId: formulaire.get("churchId"),
    consent: formulaire.get("consent"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  // Lot E2 · Pas d'annonces par courriel vers une adresse pas encore confirmée (connexion directe après l'inscription) :
  // quelqu'un qui aurait saisi l'adresse d'un autre ne peut pas l'inscrire à des envois. Se désabonner reste possible.
  if (saisie.data.consent && (await getAdresseAConfirmer()))
    return { etat: "erreur", erreur: "refus" };
  const { error } = await supabase.rpc("set_my_email_announcements", {
    p_church: saisie.data.churchId,
    p_consent: saisie.data.consent,
  });
  if (error !== null) {
    journaliserErreur("moi.courriels_refuse", error, "set_my_email_announcements");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

// V06-25 · Enregistrer un verset, un message ou un programme (la base vérifie qu'il est visible par la personne),
// et le retirer (le sien seulement).
export async function enregistrer(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = enregistrerSchema.safeParse(Object.fromEntries(formulaire));
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const d = saisie.data;
  const { error } = await supabase.rpc("save_item", {
    p_church: d.churchId,
    p_kind: d.kind,
    p_verse_day: d.kind === "verse" ? d.verseDay : undefined,
    p_message: d.kind === "message" ? d.messageId : undefined,
    p_service: d.kind === "service" ? d.serviceId : undefined,
  });
  if (error !== null) {
    journaliserErreur("moi.enregistrement_refuse", error, "save_item");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

export async function retirerEnregistre(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = retirerEnregistreSchema.safeParse({ id: formulaire.get("id") });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("unsave_item", { p_id: saisie.data.id });
  if (error !== null) {
    journaliserErreur("moi.retrait_refuse", error, "unsave_item");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

// V06-25 · La fiche modifiable : prénom, nom, sexe, naissance, téléphone (la base vérifie et journalise)
export async function modifierFiche(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = profilSchema.safeParse({
    firstName: formulaire.get("firstName"),
    lastName: formulaire.get("lastName"),
    sex: formulaire.get("sex") ?? "",
    birthDate: formulaire.get("birthDate") ?? "",
    phone: formulaire.get("phone") ?? "",
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const [supabase, communaute] = await Promise.all([getServerSupabase(), getCurrentCommunity()]);
  if (supabase === null || communaute === null) return { etat: "erreur", erreur: "technique" };
  const f = saisie.data;
  const { error } = await supabase.rpc("update_my_profile", {
    p_community: communaute.id,
    p_first_name: f.firstName,
    p_last_name: f.lastName,
    p_sex: f.sex ?? undefined,
    p_birth_date: f.birthDate ?? undefined,
    p_phone: f.phone ?? undefined,
  });
  if (error !== null) {
    journaliserErreur("moi.fiche_refusee", error, "update_my_profile");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

// V06-26 · Qui voit mon anniversaire : mes responsables, ou personne
export async function changerAnniversaire(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = anniversaireSchema.safeParse({ visibility: formulaire.get("visibility") });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const [supabase, communaute] = await Promise.all([getServerSupabase(), getCurrentCommunity()]);
  if (supabase === null || communaute === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("set_my_birthday_visibility", {
    p_community: communaute.id,
    p_visibility: saisie.data.visibility,
  });
  if (error !== null) {
    journaliserErreur("moi.anniversaire_refuse", error, "set_my_birthday_visibility");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}
