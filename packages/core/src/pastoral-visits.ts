import { z } from "zod";
export const pastoralVisitSchema = z
  .object({
    membershipId: z.uuid(),
    kind: z.enum(["visit", "call"]),
    happenedOn: z.iso.date(),
    summary: z.string().trim().min(1).max(5000),
    followUp: z.string().trim().max(2000).default(""),
  })
  .strict();
export const pastoralVisitRowSchema = z
  .object({
    id: z.uuid(),
    kind: z.enum(["visit", "call"]),
    happened_on: z.iso.date(),
    summary: z.string(),
    follow_up: z.string(),
    author_person_id: z.uuid(),
    // Lot H2 · Les précisions ajoutées ensuite, dans l'ordre (un journal : la visite ne se réécrit pas)
    addenda: z
      .array(
        z
          .object({
            id: z.uuid(),
            body: z.string(),
            created_at: z.string().min(1),
            author_person_id: z.uuid(),
          })
          .strict(),
      )
      .default([]),
  })
  .strict();
export type PastoralVisit = z.infer<typeof pastoralVisitRowSchema>;

// Lot H2 · Ajouter une précision à une visite
export const pastoralVisitAddendumSchema = z
  .object({ visitId: z.uuid(), body: z.string().trim().min(1).max(2000) })
  .strict();
