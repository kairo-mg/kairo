import { z } from "zod";
import { appRoleSchema } from "./schemas/roles";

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
