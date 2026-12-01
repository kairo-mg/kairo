import { z } from "zod";

// Lot G1 · La cloche de l'administration : ce que rend admin_notifications (lu par ce schéma, règle 4 : une forme
// inattendue n'affiche rien plutôt qu'un panneau à moitié juste), et l'élément à marquer comme lu.
export const ADMIN_NOTIFICATION_KINDS = ["absence", "department", "invitation", "role"] as const;
export type AdminNotificationKind = (typeof ADMIN_NOTIFICATION_KINDS)[number];

export const adminNotificationsSchema = z.object({
  unread: z.number().int().min(0),
  items: z
    .array(
      z.object({
        kind: z.enum(ADMIN_NOTIFICATION_KINDS),
        id: z.uuid(),
        created_at: z.string().min(1),
        read: z.boolean(),
        person_name: z.string(),
        detail: z.string().nullable(),
        membership_id: z.uuid().nullable(),
      }),
    )
    .max(50),
});
export type AdminNotifications = z.infer<typeof adminNotificationsSchema>;

export const adminNotificationReadSchema = z.object({
  kind: z.enum(ADMIN_NOTIFICATION_KINDS),
  id: z.uuid(),
});

// L'écran où se décide chaque sorte d'élément
export function adresseNotificationAdmin(kind: AdminNotificationKind): string {
  switch (kind) {
    case "absence":
      return "/admin/alertes";
    case "department":
      return "/admin/demandes";
    case "invitation":
      return "/admin/fideles/inviter";
    case "role":
      return "/admin/roles";
  }
}
