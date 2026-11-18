import { LOCALES } from "@kairo/i18n";
import { z } from "zod";
import { regionSchema } from "./cell";
import { themeSchema, type Theme } from "./theme";

// La langue d'une communauté : les langues PRÉVUES, listées une seule fois dans packages/i18n (fr au pilote).
// Une communauté peut être configurée en « en » ou « es » : la langue AFFICHÉE reste le français tant que cette langue
// n'est pas active (resolveLocale). Un test relie cette liste à la base et à packages/i18n.
export const localeSchema = z.enum(LOCALES);
export type Locale = z.infer<typeof localeSchema>;

// Ce que renvoie la fonction SQL public.get_community_theme(host), colonne par colonne.
// Les types générés disent « string » pour logo_path et primary_color alors qu'ils peuvent être vides :
// ce schéma est la vérité, et il vérifie aussi ce que la base renvoie (on ne fait pas confiance aveuglément).
export const themeRowSchema = z.object({
  id: z.uuid(),
  slug: z.string().min(1),
  name: z.string().min(1),
  // Chemin d'un fichier du compartiment « branding » : jamais un lien, jamais « .. », jamais une barre au début
  logo_path: z
    .string()
    .regex(/^[A-Za-z0-9][A-Za-z0-9._/-]*$/)
    .refine((path) => !path.includes(".."))
    .nullable(),
  primary_color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .nullable(),
  default_locale: localeSchema,
  // Les rôles de couleur autres que celui de primary_color (un objet, éventuellement vide)
  theme: themeSchema,
  // La région de la cellule de la communauté, où vivent ses comptes (décision 24)
  cell: regionSchema,
});

// La fonction renvoie zéro ou une ligne (le domaine est unique)
export const themeRowsSchema = z.array(themeRowSchema).max(1);

export type ThemeRow = z.infer<typeof themeRowSchema>;

// La communauté, telle que le reste du code la voit
export type Community = {
  id: string;
  slug: string;
  name: string;
  logoPath: string | null;
  primaryColor: string | null;
  defaultLocale: Locale;
  theme: Theme;
  // La région de sa cellule (« ca-central ») : la base où vivent ses comptes et ses sessions (décision 24)
  cell: string;
};

export function toCommunity(row: ThemeRow): Community {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    logoPath: row.logo_path,
    primaryColor: row.primary_color,
    defaultLocale: row.default_locale,
    theme: row.theme,
    cell: row.cell,
  };
}
