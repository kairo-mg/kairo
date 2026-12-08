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
  // Socle de la fidélité à la planche (3 décembre 2026) : le fond de la page, les lignes, le contour des cartes.
  // Par défaut (globals.css) : surface, surface-muted et la couleur des lignes, comme avant.
  "surface-page",
  "line",
  "card-line",
] as const;

export type ThemeRole = (typeof THEME_ROLES)[number];

// Les rôles de police (V01-20) : même règle d'or, « font-heading » devient --font-heading (et la classe font-heading).
export const FONT_ROLES = ["font-heading", "font-body"] as const;
export type FontRole = (typeof FONT_ROLES)[number];

// La valeur d'un rôle de police n'est PAS un nom de police libre : c'est un mot de cette LISTE FERMÉE, que theme.ts
// traduit en une police que l'application a elle-même chargée. Un nom libre finirait dans le CSS de la page
// (injection). Liste répétée dans la base (kairo.is_valid_theme, migration theme_fonts) : on change les deux.
export const FONTS = ["montserrat", "system"] as const;
export type Font = (typeof FONTS)[number];

// Une couleur ne peut être QUE « #rrggbb » : jamais « red », jamais « rgb(...) », jamais du CSS.
// C'est ce qui rend l'injection dans la page sans danger (voir theme.ts).
export const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const fontSchema = z.enum(FONTS);

// Chaque rôle est facultatif : une communauté peut ne définir que brand-primary, les autres prennent les
// valeurs par défaut de la plateforme. « strict » refuse toute clé qui n'est pas dans la liste.
const couleurs = Object.fromEntries(
  THEME_ROLES.map((role) => [role, hexColorSchema.optional()]),
) as Record<ThemeRole, z.ZodOptional<typeof hexColorSchema>>;

const polices = Object.fromEntries(
  FONT_ROLES.map((role) => [role, fontSchema.optional()]),
) as Record<FontRole, z.ZodOptional<typeof fontSchema>>;

export const themeSchema = z.strictObject({ ...couleurs, ...polices });

export type Theme = z.infer<typeof themeSchema>;
