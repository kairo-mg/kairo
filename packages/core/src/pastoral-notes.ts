import { z } from "zod";

export const pastoralMembershipSchema = z.uuid();
export const pastoralNoteSchema = z
  .object({
    membershipId: z.uuid(),
    body: z.string().trim().min(1).max(10000),
  })
  .strict();
export const pastoralNoteRowSchema = z
  .object({
    id: z.uuid(),
    body: z.string(),
    created_at: z.iso.datetime({ offset: true }),
    author_person_id: z.uuid(),
    restricted: z.boolean(),
  })
  .strict();
export type PastoralNote = z.infer<typeof pastoralNoteRowSchema>;
