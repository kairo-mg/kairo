import { z } from "zod";

// V07-12 · Le mode formation : ajouter un membre de l'église réelle à l'équipe de formation (add_training_member). Les
// rôles de toute l'église seulement ; ceux d'une tribu ou d'un département se donnent ensuite par l'écran des rôles.
export const ROLES_FORMATION = ["pastor", "treasurer", "welcome", "media", "super_admin"] as const;
export type RoleFormation = (typeof ROLES_FORMATION)[number];

export const membreFormationSchema = z.object({
  personne: z.uuid(),
  role: z.enum(ROLES_FORMATION),
});

// Ce que rend training_candidates : les membres d'une église réelle qui ont un compte
export const candidatsFormationSchema = z
  .array(
    z.object({
      person_id: z.uuid(),
      first_name: z.string(),
      last_name: z.string(),
      roles: z.array(z.string()),
    }),
  )
  .max(5000);
export type CandidatFormation = z.infer<typeof candidatsFormationSchema>[number];
