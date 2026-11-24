import { z } from "zod";

// V05-05 · Les états d'une personne à suivre (follow_up_list), et le filtre de l'écran « Fidèles à suivre ».
export const FOLLOW_UP_STATES = ["to_call", "to_welcome", "call_done", "visit_done"] as const;
export type FollowUpState = (typeof FOLLOW_UP_STATES)[number];

// Le filtre vient de l'adresse (?etat=…) : une valeur inconnue revient à « tous », sans erreur
export const followUpFilterSchema = z.enum(FOLLOW_UP_STATES).optional().catch(undefined);

// V05-06 · Les motifs d'un changement de statut (membership_status_history.reason)
export const STATUS_CHANGE_REASONS = [
  "initial",
  "registration",
  "manual",
  "newcomer_90_days",
  "officialisation",
  "archive",
  "restore",
  "adult_18",
] as const;
export type StatusChangeReason = (typeof STATUS_CHANGE_REASONS)[number];

// V05-08, V05-09 · Les étapes du parcours vers « membre » (catalogue de la base : membership_step_keys). « tribe » se
// constate (appartenance à une tribu active) : elle peut être exigée, jamais cochée à la main.
export const MEMBERSHIP_STEP_KEYS = ["integration", "baptism", "commitment", "tribe"] as const;
export type MembershipStepKey = (typeof MEMBERSHIP_STEP_KEYS)[number];
export const RECORDABLE_STEP_KEYS = ["integration", "baptism", "commitment"] as const;

// Le formulaire « Devenir membre » : les étapes cochées (cases du même nom, répétées)
export const membershipRequirementsSchema = z
  .array(z.enum(MEMBERSHIP_STEP_KEYS))
  .max(MEMBERSHIP_STEP_KEYS.length)
  .transform((cles) => [...new Set(cles)]);

// Noter ou retirer une étape franchie, sur la fiche
export const membershipStepSchema = z.object({
  membershipId: z.uuid(),
  etape: z.enum(RECORDABLE_STEP_KEYS),
  franchie: z.enum(["oui", "non"]).transform((v) => v === "oui"),
});

// V05-11 · Suppression Loi 25 : la demande écrite de la personne (case) et son nom complet tapé en confirmation. La base
// compare le nom elle-même (delete_person_loi25) ; ce schéma n'en vérifie que la forme.
export const loi25DeletionSchema = z.object({
  membershipId: z.uuid(),
  demandeEcrite: z.literal("oui"),
  confirmation: z.string().trim().min(2).max(250),
});

// V05-11 · Garder (ou ne plus garder) une note pastorale, par le pasteur principal
export const noteLegalHoldSchema = z.object({
  noteId: z.uuid(),
  garder: z.boolean(),
});
