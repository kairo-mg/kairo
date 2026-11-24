"use server";

import { membershipIdSchema, membershipStepSchema, tribeAssignSchema } from "@kairo/core";
import { erreurDeLaBase, type EtatAction } from "../../../../lib/admin/etat-action";
import { journaliserErreur } from "../../../../lib/journal";
import { getServerSupabase } from "../../../../lib/supabase/server";

// V03-12 · Assigner une tribu (ou aucune) à une personne. La base décide (assign_tribe : accueil, pasteur ou super admin
// de son église, aal2 ; tribu de la même église ; une seule tribu active, l'historique reste ; journalisé).
export async function assignerTribu(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = tribeAssignSchema.safeParse({
    membershipId: formulaire.get("membershipId"),
    tribu: formulaire.get("tribu"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("assign_tribe", {
    p_membership: saisie.data.membershipId,
    // « Aucune tribu » : null. Les types générés ne savent pas qu'un paramètre de fonction SQL peut être nul
    p_tribe: saisie.data.tribu as string,
  });
  if (error !== null) {
    journaliserErreur("fideles.tribu_refusee", error, "assign_tribe");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

// V05-09 · Noter (ou retirer) une étape franchie du parcours vers membre. La base décide (record_membership_step : le
// pasteur, ou le responsable de la tribu de la personne, aal2) ; la tribu ne se coche pas, elle se constate.
export async function noterEtape(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = membershipStepSchema.safeParse({
    membershipId: formulaire.get("membershipId"),
    etape: formulaire.get("etape"),
    franchie: formulaire.get("franchie"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("record_membership_step", {
    p_membership: saisie.data.membershipId,
    p_step: saisie.data.etape,
    p_done: saisie.data.franchie,
  });
  if (error !== null) {
    journaliserErreur("fideles.etape_refusee", error, "record_membership_step");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

// V05-09 · Officialiser comme membre : le pasteur principal seulement, et seulement si les étapes exigées sont franchies.
// Le serveur et la base le vérifient (officialize_member), même si le bouton est affiché.
export async function officialiser(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = membershipIdSchema.safeParse(formulaire.get("membershipId"));
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("officialize_member", { p_membership: saisie.data });
  if (error !== null) {
    journaliserErreur("fideles.officialisation_refusee", error, "officialize_member");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

// V05-10 · Archiver une fiche : le pasteur ou le super admin (archive_membership, aal2). Refusé si la personne a encore un
// rôle (23503). La case de confirmation est exigée ici aussi (règle 4), pas seulement dans le formulaire.
export async function archiverFiche(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = membershipIdSchema.safeParse(formulaire.get("membershipId"));
  if (!saisie.success || formulaire.get("confirmation") !== "oui")
    return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("archive_membership", { p_membership: saisie.data });
  if (error !== null) {
    journaliserErreur("fideles.archivage_refuse", error, "archive_membership");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

// V05-10 · Restaurer une fiche archivée (restore_membership) : le statut d'avant revient.
export async function restaurerFiche(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = membershipIdSchema.safeParse(formulaire.get("membershipId"));
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("restore_membership", { p_membership: saisie.data });
  if (error !== null) {
    journaliserErreur("fideles.restauration_refusee", error, "restore_membership");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}
