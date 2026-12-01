import { z } from "zod";

// Lot E5 · Ce que rend visited_church après un passage comme visiteur dans une autre église de la communauté (lu par
// ce schéma, règle 4 : une forme inattendue n'affiche rien plutôt qu'un accueil à moitié juste).
export const egliseVisiteeSchema = z.object({
  name: z.string().min(1),
  city: z.string().nullable(),
  timezone: z.string().min(1),
  services: z
    .array(
      z.object({
        title: z.string().min(1),
        starts_at: z.string().min(1),
        location: z.string().nullable(),
      }),
    )
    .max(3),
});
export type EgliseVisitee = z.infer<typeof egliseVisiteeSchema>;
