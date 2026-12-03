"use server";

import {
  groupArchiveSchema,
  groupCreateSchema,
  groupPresentationSchema,
  groupRenameSchema,
} from "@kairo/core";
import { erreurDeLaBase, type EtatAction } from "../../../../lib/admin/etat-action";
import { getActiveChurch } from "../../../../lib/auth";
import { journaliserErreur } from "../../../../lib/journal";
import { getServerSupabase } from "../../../../lib/supabase/server";

// V03-10 · Créer, renommer, archiver une tribu ou un département de l'église ACTIVE. Formulaire validé par Zod
// (règle 4) ; la base décide (create_group, rename_group, archive_group : super admin ou pasteur principal, aal2 ;
// un groupe qui a encore un responsable ne s'archive pas). Jamais de redirection (V02-07).

export async function creerGroupe(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = groupCreateSchema.safeParse({
    type: formulaire.get("type"),
    name: formulaire.get("name"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const [supabase, eglise] = await Promise.all([getServerSupabase(), getActiveChurch()]);
  if (supabase === null || eglise === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("create_group", {
    p_church: eglise.id,
    p_type: saisie.data.type,
    p_name: saisie.data.name,
  });
  if (error !== null) {
    journaliserErreur("groupes.creation_refusee", error, "create_group");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

export async function renommerGroupe(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = groupRenameSchema.safeParse({
    type: formulaire.get("type"),
    groupId: formulaire.get("groupId"),
    name: formulaire.get("name"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("rename_group", {
    p_type: saisie.data.type,
    p_group: saisie.data.groupId,
    p_name: saisie.data.name,
  });
  if (error !== null) {
    journaliserErreur("groupes.renommage_refuse", error, "rename_group");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

export async function archiverGroupe(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = groupArchiveSchema.safeParse({
    type: formulaire.get("type"),
    groupId: formulaire.get("groupId"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("archive_group", {
    p_type: saisie.data.type,
    p_group: saisie.data.groupId,
  });
  if (error !== null) {
    journaliserErreur("groupes.archivage_refuse", error, "archive_group");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

// Lot H2 · Restaurer une tribu ou un département archivé (restore_group : super admin ou pasteur principal ; un groupe
// actif du même nom bloque). Ses anciens membres ne reviennent pas : on les rajoute au besoin.
export async function restaurerGroupe(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const saisie = groupArchiveSchema.safeParse({
    type: formulaire.get("type"),
    groupId: formulaire.get("groupId"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("restore_group", {
    p_type: saisie.data.type,
    p_group: saisie.data.groupId,
  });
  if (error !== null) {
    journaliserErreur("groupes.restauration_refusee", error, "restore_group");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

// Socle de la planche · L'icône d'un département (liste fermée) ou le lien du groupe WhatsApp d'une tribu. Zod relit
// la saisie (règle 4 : une icône de la liste, un lien chat.whatsapp.com ou vide) ; la base décide
// (set_group_presentation : super admin, pasteur principal, ou le responsable de la tribu pour son lien).
export async function changerPresentation(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const type = formulaire.get("type");
  const icone = formulaire.get("icon");
  const saisie = groupPresentationSchema.safeParse(
    type === "department"
      ? { type, groupId: formulaire.get("groupId"), icon: icone === "" ? null : icone }
      : { type, groupId: formulaire.get("groupId"), whatsapp: formulaire.get("whatsapp") ?? "" },
  );
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const { error } = await supabase.rpc("set_group_presentation", {
    p_type: saisie.data.type,
    p_group: saisie.data.groupId,
    // La fonction prend les deux : seule la valeur du type demandé compte
    p_icon: (saisie.data.type === "department" ? saisie.data.icon : null) as string,
    p_whatsapp: (saisie.data.type === "tribe" ? saisie.data.whatsapp : null) as string,
  });
  if (error !== null) {
    journaliserErreur("groupes.presentation_refusee", error, "set_group_presentation");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}
