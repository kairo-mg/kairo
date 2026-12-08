import { z } from "zod";
export const sensitiveScopeSchema = z.enum(["pastoral_notes", "named_donations"]);
export const sensitiveGrantSchema = z
  .object({
    membershipId: z.uuid(),
    scope: sensitiveScopeSchema,
    reason: z.string().trim().min(3).max(500),
    expiresAt: z.iso.datetime({ offset: true }).optional(),
  })
  .strict();
export const sensitiveGrantIdSchema = z.uuid();
export type SensitiveScope = z.infer<typeof sensitiveScopeSchema>;

export const sensitiveNotesFilterSchema = z
  .object({ query: z.string().trim().max(100).default(""), membershipId: z.uuid().optional() })
  .strict();
