import { cache } from "react";
import { journaliserErreur } from "./journal";
import { getServerSupabase } from "./supabase/server";

// V03-13 · Les modules actifs d'une église (church_modules : lisible par ses membres), pour hasModule (packages/core) à
// l'écran et sur le serveur. Fermé par défaut : en cas d'erreur, aucun module (journalisé).
export const getChurchModules = cache(async (egliseId: string): Promise<Map<string, boolean>> => {
  const supabase = await getServerSupabase();
  if (supabase === null) return new Map();
  const { data, error } = await supabase.rpc("church_modules", { p_church: egliseId });
  if (error !== null) {
    journaliserErreur("modules.lecture_refusee", error, "church_modules");
    return new Map();
  }
  return new Map((data ?? []).map((m) => [m.module_key, m.enabled] as const));
});

// Les clés des modules actifs, pour hasModule
export async function getActiveModuleKeys(egliseId: string): Promise<string[]> {
  return [...(await getChurchModules(egliseId))].filter(([, actif]) => actif).map(([cle]) => cle);
}
