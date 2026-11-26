import { z } from "zod";

// Lot P2 · P2-04 · Ce que rend fidele_home (P2-03) : tout l'accueil de l'espace fidèle en un objet. La page le LIT par
// ce schéma (règle 4 : on ne fait pas confiance à une forme, même venue de notre base) ; une forme inattendue est
// traitée comme une erreur (blocs vides), jamais affichée à moitié.
const horodatage = z.string().min(1);

export const accueilFideleSchema = z.object({
  first_name: z.string(),
  church: z.object({ id: z.uuid(), name: z.string(), timezone: z.string().min(1) }).nullable(),
  verse: z
    .object({ reference: z.string(), text: z.string(), day_of_year: z.number().int() })
    .nullable(),
  unread: z.number().int().min(0),
  streak: z.object({ current_weeks: z.number().int().min(0), lit: z.boolean() }).nullable(),
  live: z.object({ id: z.uuid(), platforms: z.array(z.string()) }).nullable(),
  announcements: z
    .array(
      z.object({
        id: z.uuid(),
        title: z.string(),
        sent_at: horodatage,
        target_type: z.string().nullable(),
        target_name: z.string().nullable(),
      }),
    )
    .max(3),
  agenda: z.boolean(),
  next_service: z
    .object({
      id: z.uuid(),
      title: z.string(),
      starts_at: horodatage,
      ends_at: horodatage,
      location: z.string(),
      group_name: z.string().nullable(),
    })
    .nullable(),
  saved_verse_id: z.uuid().nullable(),
  saved_service_id: z.uuid().nullable(),
});
export type AccueilFidele = z.infer<typeof accueilFideleSchema>;
