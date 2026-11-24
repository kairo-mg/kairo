import { z } from "zod";
import { MEMBERSHIP_STATUSES } from "./schemas/roles";

// V06-05 · L'audience d'un message (décision 13) : DÉCLARATIVE, enregistrée telle quelle dans messages.audience, puis
// calculée et figée à l'envoi par une fonction SQL (lot 21). Ce schéma est le contrat : l'écran d'écriture (V06-06) et
// l'envoi (V06-07) le valident tous les deux. Champs inconnus refusés (strict) : rien d'autre n'entre dans la base.
//   cible : toute l'église, une tribu, un département, ou les responsables ;
//   filtres facultatifs : statuts, sexe, tranche d'âge. Un filtre d'âge d'adultes exclut toujours les mineurs (décision
//   13) : c'est la fonction d'envoi qui l'applique, avec l'âge d'autonomie de l'église.
export const messageAudienceSchema = z
  .object({
    cible: z.discriminatedUnion("type", [
      z.object({ type: z.literal("church") }).strict(),
      z.object({ type: z.literal("tribe"), id: z.uuid() }).strict(),
      z.object({ type: z.literal("department"), id: z.uuid() }).strict(),
      z.object({ type: z.literal("leaders") }).strict(),
    ]),
    statuts: z.array(z.enum(MEMBERSHIP_STATUSES)).min(1).max(MEMBERSHIP_STATUSES.length).optional(),
    sexe: z.enum(["male", "female"]).optional(),
    age: z
      .object({
        min: z.int().min(0).max(120).optional(),
        max: z.int().min(0).max(120).optional(),
      })
      .strict()
      .refine((a) => a.min === undefined || a.max === undefined || a.min <= a.max, {
        message: "age",
      })
      .optional(),
  })
  .strict();
export type MessageAudience = z.infer<typeof messageAudienceSchema>;

// V06-04 · Une notification (marquer comme lue)
export const notificationIdSchema = z.uuid();

// V06-08 · Le choix « Recevoir les annonces par courriel », pour une église
export const emailAnnouncementsSchema = z.object({
  churchId: z.uuid(),
  consent: z.enum(["oui", "non"]).transform((v) => v === "oui"),
});

// V06-08 · Le jeton d'un lien de désabonnement : « <appartenance>.<signature> » (la base vérifie la signature)
export const unsubscribeTokenSchema = z.string().regex(/^[0-9a-f-]{36}\.[A-Za-z0-9_-]{43}$/);
