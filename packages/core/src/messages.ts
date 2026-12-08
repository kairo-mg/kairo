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

// V06-06 · L'écran « Messages et annonces » (planche « annonces ») : un groupe, puis trois filtres simples. Chaque
// choix de l'écran se traduit en audience déclarative (ci-dessus) : c'est elle qui part à la base, pour le compteur
// comme pour l'envoi.
export const MESSAGE_FORM_STATUSES = ["member", "assembly", "newcomer", "visitor"] as const;
export const MESSAGE_AGE_RANGES = {
  "18-35": { min: 18, max: 35 },
  "36-59": { min: 36, max: 59 },
  "60+": { min: 60 },
} as const;
export type MessageAgeRange = keyof typeof MESSAGE_AGE_RANGES;
const AGE_KEYS = Object.keys(MESSAGE_AGE_RANGES) as [MessageAgeRange, ...MessageAgeRange[]];

// groupe : « church », « leaders », « tribe:<id> » ou « department:<id> »
const GROUPE =
  /^(church|leaders|(tribe|department):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

export const messageAudienceFormSchema = z
  .object({
    groupe: z.string().regex(GROUPE),
    statut: z.enum(["tous", ...MESSAGE_FORM_STATUSES]).default("tous"),
    sexe: z.enum(["tous", "male", "female"]).default("tous"),
    age: z.enum(["tous", ...AGE_KEYS]).default("tous"),
  })
  .transform((f): MessageAudience => {
    const [type, id] = f.groupe.split(":") as [string, string | undefined];
    const cible =
      type === "tribe" || type === "department"
        ? { type, id: id ?? "" }
        : { type: type as "church" | "leaders" };
    return messageAudienceSchema.parse({
      cible,
      ...(f.statut === "tous" ? {} : { statuts: [f.statut] }),
      ...(f.sexe === "tous" ? {} : { sexe: f.sexe }),
      ...(f.age === "tous" ? {} : { age: MESSAGE_AGE_RANGES[f.age] }),
    });
  });

// L'envoi : l'identifiant est choisi à l'affichage de l'écran (rejouer l'envoi ne crée pas de doublon)
export const messageSendSchema = z.object({
  id: z.uuid(),
  titre: z.string().trim().min(1).max(120),
  texte: z.string().trim().min(1).max(5000),
  accueil: z
    .literal("oui")
    .optional()
    .transform((v) => v === "oui"),
});
export const messageIdSchema = z.uuid();

// Lot H2 · Corriger une annonce envoyée (titre et texte, mêmes limites que l'envoi), ou la retirer (confirmation)
export const messageEditSchema = z.object({
  messageId: z.uuid(),
  titre: z.string().trim().min(1).max(120),
  texte: z.string().trim().min(1).max(5000),
});
export const messageWithdrawSchema = z.object({
  messageId: z.uuid(),
  confirmation: z.literal("oui"),
});

// V06-07, V06-09 · Les paragraphes d'un message (courriel et page du message) : une ligne vide sépare deux paragraphes ;
// le navigateur envoie « \r\n ».
export function messageParagraphs(texte: string): string[] {
  return texte
    .replaceAll("\r\n", "\n")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p !== "");
}

// V06-04 · Une notification (marquer comme lue)
export const notificationIdSchema = z.uuid();

// V06-08 · Le choix « Recevoir les annonces par courriel », pour une église
export const emailAnnouncementsSchema = z.object({
  churchId: z.uuid(),
  consent: z.enum(["oui", "non"]).transform((v) => v === "oui"),
});

// V06-08 · Le jeton d'un lien de désabonnement : « <appartenance>.<signature> » (la base vérifie la signature)
export const unsubscribeTokenSchema = z.string().regex(/^[0-9a-f-]{36}\.[A-Za-z0-9_-]{43}$/);
