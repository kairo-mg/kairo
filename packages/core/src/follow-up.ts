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
