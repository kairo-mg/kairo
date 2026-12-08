import { z } from "zod";
import { DEPARTMENT_ICONS, WHATSAPP_GROUP_LINK } from "./groups";
import { membershipStatusSchema } from "./schemas/roles";

// Lot P2 (suite) · Ce que rendent fidele_agenda (P2-05), fidele_moi (P2-06) et fidele_eglise : chaque écran de l'espace
// fidèle en un objet. La page le LIT par ces schémas (règle 4 : on ne fait pas confiance à une forme, même venue de
// notre base) ; une forme inattendue est traitée comme une erreur (écran vide), jamais affichée à moitié.
const horodatage = z.string().min(1);

// L'agenda : SON église (fuseau), le module Agenda, et les programmes qui la concernent
export const agendaFideleSchema = z.object({
  church: z.object({ id: z.uuid(), timezone: z.string().min(1) }).nullable(),
  agenda: z.boolean(),
  services: z
    .array(
      z.object({
        id: z.uuid(),
        title: z.string(),
        starts_at: horodatage,
        ends_at: horodatage,
        location: z.string(),
        audience: z.enum(["church", "tribe", "department"]),
        audience_id: z.uuid().nullable(),
        group_name: z.string().nullable(),
      }),
    )
    .max(300),
});
export type AgendaFidele = z.infer<typeof agendaFideleSchema>;

// « Moi » : la carte de membre (my_member_card), les courriels d'annonces (my_email_preferences) et les églises où
// signaler une absence (my_absence_churches), dans leurs formes d'origine
export const moiFideleSchema = z.object({
  church_id: z.uuid().nullable(),
  member_card: z
    .object({
      first_name: z.string(),
      last_name: z.string(),
      status: membershipStatusSchema,
      tribe_name: z.string().nullable(),
      joined_at: horodatage,
      church_name: z.string(),
      timezone: z.string().min(1),
    })
    .nullable(),
  email_preferences: z.array(
    z.object({
      church_id: z.uuid(),
      church_name: z.string(),
      email_announcements: z.boolean(),
      has_email: z.boolean(),
    }),
  ),
  absence_churches: z.array(
    z.object({
      church_id: z.uuid(),
      membership_id: z.uuid(),
      name: z.string(),
      timezone: z.string().min(1),
    }),
  ),
});
export type MoiFidele = z.infer<typeof moiFideleSchema>;

// « Mon église » : les départements de SON église et le statut de SES adhésions.
// Lot D2b · Et la carte « Ma tribu » ; pour chaque groupe, son responsable (« Prénom N. ») et son nombre de membres.
// Absents (base pas encore migrée, ou personne sans appartenance) ou null : l'écran ne les affiche pas.
const responsableSchema = z.string().nullish();
const nombreSchema = z.number().int().nonnegative().nullish();
export const egliseFideleSchema = z.object({
  church_id: z.uuid().nullable(),
  tribe: z
    .object({
      id: z.uuid(),
      name: z.string(),
      leader: responsableSchema,
      members: nombreSchema,
      // Socle de la planche : le lien du groupe WhatsApp de SA tribu (absent ou null : pas de bouton)
      whatsapp: z.string().regex(WHATSAPP_GROUP_LINK).nullish(),
    })
    .nullish(),
  departments: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      status: z.enum(["pending", "active"]).nullable(),
      // Socle de la planche : l'icône du département (liste fermée ; absente ou null : l'icône par défaut)
      icon: z.enum(DEPARTMENT_ICONS).nullish(),
      leader: responsableSchema,
      members: nombreSchema,
    }),
  ),
});
export type EgliseFidele = z.infer<typeof egliseFideleSchema>;
