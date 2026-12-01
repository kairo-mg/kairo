import { adminNotificationsSchema, type AdminNotifications } from "@kairo/core";
import { cache } from "react";
import { journaliserErreur } from "../journal";
import { getServerSupabase } from "../supabase/server";

// Lot G1 · Les notifications de la cloche (admin_notifications), lues UNE fois par requête : le gabarit en fait le
// panneau, la page /admin/notifications sa liste. La base décide de ce que chacun voit ; une forme inattendue ou un
// refus : aucune notification (jamais un panneau à moitié juste).
export const notificationsAdmin = cache(
  async (egliseId: string): Promise<AdminNotifications | null> => {
    const db = await getServerSupabase();
    if (db === null) return null;
    const { data, error } = await db.rpc("admin_notifications", { p_church: egliseId });
    if (error !== null) {
      journaliserErreur("admin.notifications_illisibles", error, "admin_notifications");
      return null;
    }
    const lu = adminNotificationsSchema.safeParse(data);
    if (!lu.success) {
      journaliserErreur("admin.notifications_illisibles", { code: "forme" }, "admin_notifications");
      return null;
    }
    return lu.data;
  },
);
