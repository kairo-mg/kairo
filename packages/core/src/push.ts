import { z } from "zod";

// V06-18 · Notifications Web Push. Ce que le navigateur envoie quand la personne accepte les notifications
// (PushSubscription.toJSON()) et ce que l'écran des préférences envoie. La base revérifie tout (contraintes, fonctions).

// L'adresse du service de notifications du navigateur (Apple, Google, Mozilla) : https seulement, sans espace
const endpointSchema = z
  .string()
  .max(1000)
  .regex(/^https:\/\/[^\s/?#]+\/\S*$/);

export const pushSubscriptionSchema = z.object({
  endpoint: endpointSchema,
  keys: z.object({
    // La clé publique P-256 du navigateur (65 octets) et son secret (16 octets), en base64url
    p256dh: z.string().regex(/^[A-Za-z0-9_-]{86,88}$/),
    auth: z.string().regex(/^[A-Za-z0-9_-]{22,24}$/),
  }),
});
export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;

export const pushEndpointSchema = z.object({ endpoint: endpointSchema });
// L'identifiant de l'abonnement gardé dans le cookie de l'appareil (relu à la déconnexion)
export const pushDeviceIdSchema = z.uuid();

// Une heure « 22:00 » (pas de secondes : la base les refuse)
const heureSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
// Une case cochée arrive « on » ; décochée, elle n'arrive pas
const caseSchema = z
  .literal("on")
  .nullish()
  .transform((v) => v === "on");

export const notificationPreferencesSchema = z
  .object({
    churchId: z.uuid(),
    announcements: caseSchema,
    groups: caseSchema,
    live: caseSchema,
    alerts: caseSchema,
    quietHours: caseSchema,
    quietStart: heureSchema,
    quietEnd: heureSchema,
    liveDuringQuiet: caseSchema,
  })
  .refine((p) => p.quietStart !== p.quietEnd, { path: ["quietEnd"] });
export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>;

// Lot D2 · « M'avertir au début du culte », sur la page Direct : une seule préférence, les autres restent telles quelles
export const avertissementDirectSchema = z.object({ churchId: z.uuid(), live: z.boolean() });

// « 22:00:00 » (la base) -> « 22:00 » (le champ du formulaire)
export function heureCourte(valeur: string): string {
  return valeur.slice(0, 5);
}

// Ce qu'un service de notifications répond pour un appareil qui n'existe plus : on le supprime (V06-18)
export function abonnementExpire(statut: number | undefined): boolean {
  return statut === 404 || statut === 410;
}
