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
  })
  .strict();
export type PastoralVisit = z.infer<typeof pastoralVisitRowSchema>;
