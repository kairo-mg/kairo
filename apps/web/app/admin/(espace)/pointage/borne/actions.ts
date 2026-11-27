"use server";

import { pointageBorneSchema } from "@kairo/core";
import { getActiveChurchAuthority } from "../../../../../lib/auth";
import { getServerSupabase } from "../../../../../lib/supabase/server";

// Lot D4 · La borne d'accueil (planche « pointage ») : un toucher sur une carte pointe la présence d'une personne.
// Zod d'abord (règle 4). La base décide de tout : rôle (accueil, pasteur, super admin), module Présences, session
// active, culte de l'église et dans sa fenêtre de pointage (sync_offline_attendance, la même que le pointage hors ligne).
// Retirer une présence n'est PAS possible ici : une correction exige un motif (« Corriger une présence »).
export type ResultatBorne = "recorded" | "needsReason" | "refused" | "unavailable";

export async function pointerALaBorne(entree: unknown): Promise<ResultatBorne> {
  const saisie = pointageBorneSchema.safeParse(entree);
  if (!saisie.success) return "refused";
  try {
    const [autorite, db] = await Promise.all([getActiveChurchAuthority(), getServerSupabase()]);
    if (!autorite || !db) return "refused";
    const { data, error } = await db.rpc("sync_offline_attendance", {
      p_church: autorite.eglise.id,
      p_service: saisie.data.serviceId,
      p_person: saisie.data.personId,
      p_client: crypto.randomUUID(),
    });
    if (error) {
      if (error.code === "23514" && error.message === "Motif de correction requis")
        return "needsReason";
      return error.code === "42501" || error.code === "23514" ? "refused" : "unavailable";
    }
    return typeof data === "string" ? "recorded" : "unavailable";
  } catch {
    return "unavailable";
  }
}
