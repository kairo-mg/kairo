import { z } from "zod";

// V03-06 · Les formulaires envoient « oui/non » ; l'action convertit ce choix en booléen pour la base.
// La validation souhaitée intervient après la saisie, avant la création du compte Auth.
export const memberInvitationSchema = z.object({
  email: z.email().trim().toLowerCase().max(254),
  requiresApproval: z.enum(["oui", "non"]),
});
// L'identifiant désigne la demande ; les droits sur cette demande sont vérifiés en base, pas par le schéma.
export const memberInvitationReviewSchema = z.object({
  invitationId: z.uuid(),
  approve: z.enum(["oui", "non"]),
});
