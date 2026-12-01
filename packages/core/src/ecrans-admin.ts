import { z } from "zod";
import { MEMBERSHIP_STEP_KEYS, STATUS_CHANGE_REASONS } from "./follow-up";
import { appRoleSchema, membershipStatusSchema } from "./schemas/roles";

// Lot P6 · Ce que rendent admin_context (P6-01) et admin_dashboard : le contexte de chaque page de l'administration et
// le tableau de bord, chacun en un objet. L'application les LIT par ces schémas (règle 4 : on ne fait pas confiance à
// une forme, même venue de notre base) ; une forme inattendue est une erreur (accès refusé, tableau vide), jamais un
// écran à moitié juste.
const jour = z.iso.date();
const horodatage = z.string().min(1);
const entier = z.number().int();
const entierOuRien = entier.nullable();

// Le contexte : les églises administrées, l'église active et ce que la personne peut y faire
export const contexteAdminSchema = z
  .object({
    session_active: z.boolean(),
    churches: z.array(
      z.object({
        id: z.uuid(),
        name: z.string(),
        timezone: z.string().min(1),
        is_super_admin: z.boolean(),
      }),
    ),
    active_church_id: z.uuid().nullable(),
    person: z.object({ id: z.uuid(), first_name: z.string(), last_name: z.string() }).nullable(),
    roles: z.array(appRoleSchema),
    is_principal_pastor: z.boolean(),
    modules: z.array(z.string().min(1)),
    sensitive_notes: z.boolean(),
    // V07-12 · Les églises de formation administrées (absente quand la session est déconnectée : aucune)
    training_church_ids: z.array(z.uuid()).optional(),
  })
  // L'église active est TOUJOURS une église administrée (ou aucune) : sinon, la réponse est rejetée
  .refine(
    (c) =>
      c.active_church_id === null || c.churches.some((eglise) => eglise.id === c.active_church_id),
    { message: "église active hors de la liste" },
  );
export type ContexteAdmin = z.infer<typeof contexteAdminSchema>;

// Le tableau de bord : les formes d'origine de dashboard_kpis, dashboard_tribes, dashboard_weekly_presence,
// dashboard_monthly et donation_totals (les montants en cents arrivent en nombres : jsonb)
const optionSchema = z.object({ id: z.uuid(), name: z.string() });
export const tableauDeBordSchema = z.object({
  kpis: z
    .object({
      period_from: jour,
      period_to: jour,
      last_service_title: z.string().nullable(),
      last_service_at: horodatage.nullable(),
      last_present: entierOuRien,
      last_visitors: entierOuRien,
      last_children: entierOuRien,
      avg_last_4: entierOuRien,
      period_avg: entierOuRien,
      previous_avg: entierOuRien,
      newcomers: entierOuRien,
      previous_newcomers: entierOuRien,
      donations_cents: entierOuRien,
      donation_categories: entierOuRien,
      currency: z.string().nullable(),
      to_follow: entierOuRien,
      to_call: entierOuRien,
    })
    .nullable(),
  donation_categories: z
    .array(
      z.object({
        category_id: z.uuid(),
        category_name: z.string(),
        currency: z.string(),
        total_cents: entier,
        offerings_cents: entier,
        named_cents: entier,
        donations: entier,
      }),
    )
    .nullable(),
  tribes: z.array(
    z.object({ tribe_id: z.uuid(), tribe_name: z.string(), present: entier, members: entier }),
  ),
  weekly: z
    .array(
      z.object({
        week_end: jour,
        average: entierOuRien,
        services: entier,
        last_year_average: entierOuRien,
      }),
    )
    .nullable(),
  monthly: z
    .array(
      z.object({
        month: jour,
        newcomers: entier,
        last_year_newcomers: entier,
        donations_cents: entierOuRien,
        last_year_donations_cents: entierOuRien,
        currency: z.string().nullable(),
      }),
    )
    .nullable(),
  tribe_options: z.array(optionSchema),
  service_type_options: z.array(optionSchema),
});
export type TableauDeBord = z.infer<typeof tableauDeBordSchema>;

// Lot P6b · P6-04 · La fiche d'un fidèle (admin_member_file) : ce que la page lisait en onze étapes, dans ses formes
// d'origine. Les motifs de l'historique et les étapes du parcours suivent les listes fermées de packages/core.
const idNom = z.object({ id: z.uuid(), name: z.string() });
export const ficheAdminSchema = z.object({
  membership: z.object({
    id: z.uuid(),
    person_id: z.uuid(),
    status: membershipStatusSchema,
    consent_at: horodatage.nullable(),
    consent_by_person_id: z.uuid().nullable(),
    archived_at: horodatage.nullable(),
  }),
  person: z.object({
    first_name: z.string(),
    last_name: z.string(),
    sex: z.enum(["male", "female"]).nullable(),
    email: z.string().nullable(),
    phone: z.string().nullable(),
    anonymized_at: horodatage.nullable(),
  }),
  groups: z.array(z.object({ group_type: z.enum(["tribe", "department"]), group_id: z.uuid() })),
  tribes: z.array(idNom),
  departments: z.array(idNom),
  household: z.array(z.object({ person_id: z.uuid(), relation: z.enum(["responsible", "child"]) })),
  people: z.array(
    z.object({
      id: z.uuid(),
      first_name: z.string(),
      last_name: z.string(),
      birth_date: jour.nullable(),
    }),
  ),
  people_memberships: z.array(z.object({ id: z.uuid(), person_id: z.uuid() })),
  notes_retention_years: entier.nullable(),
  note_permissions: z.object({ can_read: z.boolean(), can_write: z.boolean() }).nullable(),
  visit_access: z.boolean(),
  history: z
    .array(
      z.object({
        id: z.uuid(),
        old_status: membershipStatusSchema.nullable(),
        new_status: membershipStatusSchema,
        reason: z.enum(STATUS_CHANGE_REASONS),
        changed_at: horodatage,
      }),
    )
    .max(20),
  path: z.array(
    z.object({
      step_key: z.enum(MEMBERSHIP_STEP_KEYS),
      required: z.boolean(),
      done: z.boolean(),
      completed_on: jour.nullable(),
    }),
  ),
  can_record_step: z.boolean(),
});
export type FicheAdmin = z.infer<typeof ficheAdminSchema>;
