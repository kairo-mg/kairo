"use server";

import { adminNotificationReadSchema } from "@kairo/core";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { journaliserErreur } from "../../../../lib/journal";
import { getServerSupabase } from "../../../../lib/supabase/server";

// Lot G1 · Marquer une notification (ou toutes) comme lue. Zod lit l'entrée (règle 4) ; l'église est celle de la
// session (verifierAccesAdmin), jamais une valeur du navigateur ; la base n'accepte qu'un élément de SA liste.
export async function marquerNotificationLue(entree: unknown): Promise<boolean> {
  const lu = adminNotificationReadSchema.safeParse(entree);
  if (!lu.success) return false;
  const [acces, db] = await Promise.all([verifierAccesAdmin(), getServerSupabase()]);
  if (!acces.ok || db === null) return false;
  const { error } = await db.rpc("mark_admin_notification_read", {
    p_church: acces.eglise.id,
    p_kind: lu.data.kind,
    p_id: lu.data.id,
  });
  if (error !== null) {
    journaliserErreur("admin.notification_lue_refusee", error, "mark_admin_notification_read");
    return false;
  }
  return true;
}

export async function toutMarquerLu(): Promise<boolean> {
  const [acces, db] = await Promise.all([verifierAccesAdmin(), getServerSupabase()]);
  if (!acces.ok || db === null) return false;
  const { error } = await db.rpc("mark_all_admin_notifications_read", {
    p_church: acces.eglise.id,
  });
  if (error !== null) {
    journaliserErreur(
      "admin.notifications_lues_refusees",
      error,
      "mark_all_admin_notifications_read",
    );
    return false;
  }
  return true;
}
