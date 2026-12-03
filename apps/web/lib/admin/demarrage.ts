import { demarrageSchema, type Demarrage } from "@kairo/core";
import { journaliser, journaliserErreur } from "../journal";
import { getServerSupabase } from "../supabase/server";

// V07-11 · L'état du démarrage de l'église active (church_onboarding) : des nombres seulement. La base revérifie les
// droits (super admin, aal2, session active) et refuse sinon : null. La forme est relue par Zod (règle 4) ; une forme
// inattendue est traitée comme une erreur, jamais affichée à moitié.
export async function demarrageDeLEglise(egliseId: string): Promise<Demarrage | null> {
  const db = await getServerSupabase();
  if (db === null) return null;
  const { data, error } = await db.rpc("church_onboarding", { p_church: egliseId });
  if (error !== null) {
    journaliserErreur("admin.demarrage_illisible", error, "church_onboarding");
    return null;
  }
  const lu = demarrageSchema.safeParse(data);
  if (!lu.success) {
    journaliser("admin.demarrage_forme", "forme_inattendue");
    return null;
  }
  return lu.data;
}
