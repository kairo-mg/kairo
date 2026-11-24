import { z } from "zod";

// V06-11 · Les plateformes du direct (décision 21 : saisies par l'église dans /admin, jamais par la console) et le
// bouton « On est en direct ». La base vérifie aussi le lien (https seulement) et les droits (équipe média, pasteur,
// super admin, module Direct).

// Un lien public en https, sans espace : jamais « javascript: » ni « http: » (le lien s'ouvre chez les fidèles). La même
// règle que la contrainte de la base (live_platforms.url).
export const livePlatformUrlSchema = z
  .string()
  .trim()
  .max(500)
  .regex(/^https:\/\/[^\s/?#]+\.[^\s/?#]+([/?#]\S*)?$/);

export const livePlatformSchema = z.object({
  id: z.uuid().optional(),
  nom: z.string().trim().min(1).max(40),
  lien: livePlatformUrlSchema,
  position: z.coerce.number().int().min(0).max(99).default(0),
});

export const livePlatformIdSchema = z.uuid();

// Les plateformes cochées : au moins une, sans doublon
export const startLiveSchema = z.object({
  plateformes: z
    .array(z.uuid())
    .min(1)
    .max(20)
    .transform((ids) => [...new Set(ids)]),
});
