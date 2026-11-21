import { z } from "zod";
import { CONSENT_VERSION } from "./inscription";

// L'accueil atteste le consentement de la personne présente ; aucun compte Auth ni contact inventé.
// Le consentement doit correspondre au texte affiché : une ancienne version ou une case absente est refusée.
export const welcomeMembershipSchema = z.object({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  sex: z.enum(["female", "male"]),
  consent: z.literal("oui"),
  consentVersion: z.literal(CONSENT_VERSION),
});
