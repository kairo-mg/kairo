import { z } from "zod";

// Les rôles de couleur d'une communauté. RÈGLE D'OR : chaque nom est EXACTEMENT celui de la variable CSS
// (« brand-primary » devient --brand-primary) et celui de la clé du JSON dans la base. Aucune traduction
// entre les trois : une traduction finirait un jour par se tromper de nom.
//
// Cette liste est répétée dans la base (kairo.is_valid_theme, migration community_theme). Si elle change,
// on change les deux, et le test d'intégration (community.integration.test.ts) relit les données de test.
export const THEME_ROLES = [
  "brand-primary",
  "brand-primary-light",
  "brand-primary-dark",
  "brand-secondary",
  "surface",
  "surface-muted",
  "text-body",
  "text-strong",
  "success",
  "danger",
  "info",
  "warning",
  "accent-1",
  "accent-2",
  "accent-3",
  "accent-4",
  "accent-5",
  "accent-6",
] as const;

export type ThemeRole = (typeof THEME_ROLES)[number];

// Une couleur ne peut être QUE « #rrggbb » : jamais « red », jamais « rgb(...) », jamais du CSS.
// C'est ce qui rend l'injection dans la page sans danger (voir theme.ts).
export const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/);

// Chaque rôle est facultatif : une communauté peut ne définir que brand-primary, les autres prennent les
// valeurs par défaut de la plateforme. « strict » refuse toute clé qui n'est pas dans la liste.
const forme = Object.fromEntries(
  THEME_ROLES.map((role) => [role, hexColorSchema.optional()]),
) as Record<ThemeRole, z.ZodOptional<typeof hexColorSchema>>;

export const themeSchema = z.strictObject(forme);

export type Theme = z.infer<typeof themeSchema>;
