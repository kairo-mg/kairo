import { cache } from "react";
import { journaliserErreur } from "../journal";
import { getServerSupabase } from "../supabase/server";

// Lot P6 · « À faire cette semaine » (V07-10, dashboard_todo), lu UNE fois par requête : le gabarit en fait la pastille
// du menu, le tableau de bord en fait sa carte. Avant : deux appels identiques sur la page d'accueil de l'administration.
// La base revérifie les droits (pasteur ou super admin, aal2, session active, module Présences) : sinon, null.
export type AFaireSemaine = {
  to_call: number | null;
  to_welcome: number | null;
  expired_invitations: number | null;
  total: number;
};

export const aFaireDeLaSemaine = cache(async (egliseId: string): Promise<AFaireSemaine | null> => {
  const db = await getServerSupabase();
  if (db === null) return null;
  const { data, error } = await db.rpc("dashboard_todo", { p_church: egliseId });
  if (error !== null) {
    journaliserErreur("admin.a_faire_illisible", error, "dashboard_todo");
    return null;
  }
  return data?.[0] ?? null;
});
