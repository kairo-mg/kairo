import { z } from "zod";

// Des dates civiles : le fuseau de l’église est appliqué au moment du calcul SQL.
export const absenceNoticeSchema = z
  .object({
    membershipId: z.uuid(),
    startsOn: z.iso.date(),
    endsOn: z.iso.date(),
    kind: z.enum(["absence", "travel"]),
  })
  .strict()
  .refine((value) => value.startsOn <= value.endsOn, { path: ["endsOn"] });
export const absenceIdSchema = z.uuid();
