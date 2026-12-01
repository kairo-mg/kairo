"use server";

import {
  serviceArchiveSchema,
  serviceIdSchema,
  serviceSchema,
  serviceTypeSchema,
} from "@kairo/core";
import { erreurDeLaBase, type EtatAction } from "../../../../lib/admin/etat-action";
import { getActiveChurch } from "../../../../lib/auth";
import { journaliserErreur } from "../../../../lib/journal";
import { getServerSupabase } from "../../../../lib/supabase/server";

// Le serveur reprend toujours l'église active. Les RPC vérifient les modules et les rôles avec aal2.
export async function saveServiceType(_previous: EtatAction, form: FormData): Promise<EtatAction> {
  const input = serviceTypeSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return { etat: "erreur", erreur: "formulaire" };
  const [db, church] = await Promise.all([getServerSupabase(), getActiveChurch()]);
  if (!db || !church) return { etat: "erreur", erreur: "technique" };
  const { error } = await db.rpc("save_service_type", {
    p_church: church.id,
    p_name: input.data.name,
    p_id: input.data.id,
  });
  if (error) journaliserErreur("cultes.ecriture_refusee", error, "cultes");
  return error ? erreurDeLaBase(error.code) : { etat: "fait" };
}
export async function saveService(_previous: EtatAction, form: FormData): Promise<EtatAction> {
  const fields = Object.fromEntries(form);
  // Un seul choix de public évite de sélectionner une tribu avec l'identifiant d'un département.
  if (typeof fields.audienceChoice === "string") {
    const [audience, group] = fields.audienceChoice.split(":");
    fields.audience = audience ?? "";
    fields.audienceId = group ?? "";
  }
  // datetime-local omet les secondes dans les navigateurs ; le contrat métier utilise le format ISO complet.
  if (typeof fields.localStart === "string" && fields.localStart.length === 16)
    fields.localStart += ":00";
  const input = serviceSchema.safeParse(fields);
  if (!input.success) return { etat: "erreur", erreur: "formulaire" };
  const [db, church] = await Promise.all([getServerSupabase(), getActiveChurch()]);
  if (!db || !church) return { etat: "erreur", erreur: "technique" };
  const value = input.data;
  const { error } = await db.rpc("save_service", {
    p_church: church.id,
    p_type: value.typeId,
    p_title: value.title,
    p_local_start: value.localStart,
    p_duration: value.duration,
    p_audience: value.audience,
    // Paramètre requis mais nullable en SQL : undefined l’omettrait et empêcherait PostgREST de trouver la RPC.
    p_audience_id: (value.audienceId ?? null) as unknown as string,
    p_location: value.location,
    p_recurrence: value.recurrence,
    p_id: value.id,
  });
  if (error) journaliserErreur("cultes.ecriture_refusee", error, "cultes");
  return error ? erreurDeLaBase(error.code) : { etat: "fait" };
}
export async function archiveService(_previous: EtatAction, form: FormData): Promise<EtatAction> {
  const input = serviceArchiveSchema.safeParse({
    id: form.get("id"),
    series: form.get("series") === "on",
  });
  if (!input.success) return { etat: "erreur", erreur: "formulaire" };
  const db = await getServerSupabase();
  if (!db) return { etat: "erreur", erreur: "technique" };
  const { error } = await db.rpc("archive_service", {
    p_id: input.data.id,
    p_series: input.data.series,
  });
  if (error) journaliserErreur("cultes.ecriture_refusee", error, "cultes");
  return error ? erreurDeLaBase(error.code) : { etat: "fait" };
}
export async function archiveServiceType(
  _previous: EtatAction,
  form: FormData,
): Promise<EtatAction> {
  const input = serviceArchiveSchema.safeParse({ id: form.get("id") });
  if (!input.success) return { etat: "erreur", erreur: "formulaire" };
  const db = await getServerSupabase();
  if (!db) return { etat: "erreur", erreur: "technique" };
  const { error } = await db.rpc("archive_service_type", { p_id: input.data.id });
  if (error) journaliserErreur("cultes.ecriture_refusee", error, "cultes");
  return error ? erreurDeLaBase(error.code) : { etat: "fait" };
}

// Lot H2 · Restaurer un culte archivé (avec les dates de sa série archivées en même temps) ou un type de culte
// (restore_service, restore_service_type : pasteur, super admin ; la base décide)
export async function restaurerCulte(_previous: EtatAction, form: FormData): Promise<EtatAction> {
  const input = serviceIdSchema.safeParse(form.get("id"));
  if (!input.success) return { etat: "erreur", erreur: "formulaire" };
  const db = await getServerSupabase();
  if (!db) return { etat: "erreur", erreur: "technique" };
  const { error } = await db.rpc("restore_service", { p_id: input.data });
  if (error) journaliserErreur("cultes.restauration_refusee", error, "restore_service");
  return error ? erreurDeLaBase(error.code) : { etat: "fait" };
}

export async function restaurerTypeCulte(
  _previous: EtatAction,
  form: FormData,
): Promise<EtatAction> {
  const input = serviceIdSchema.safeParse(form.get("id"));
  if (!input.success) return { etat: "erreur", erreur: "formulaire" };
  const db = await getServerSupabase();
  if (!db) return { etat: "erreur", erreur: "technique" };
  const { error } = await db.rpc("restore_service_type", { p_id: input.data });
  if (error) journaliserErreur("cultes.restauration_refusee", error, "restore_service_type");
  return error ? erreurDeLaBase(error.code) : { etat: "fait" };
}
