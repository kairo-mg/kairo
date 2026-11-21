import { z } from "zod";

export const memberInvitationSchema = z.object({
  email: z.email().trim().toLowerCase().max(254),
  requiresApproval: z.enum(["oui", "non"]),
});
export const memberInvitationReviewSchema = z.object({
  invitationId: z.uuid(),
  approve: z.enum(["oui", "non"]),
});
