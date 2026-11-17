import { readableForeground } from "./contrast";
import type { Community } from "./schemas/community";
import {
  FONT_ROLES,
  THEME_ROLES,
  fontSchema,
  hexColorSchema,
  type Font,
  type ThemeRole,
} from "./schemas/theme";

// Le mot de la base -> la pile de polices écrite dans le CSS. Ces textes sont écrits ICI, dans le code : rien de ce
// qui vient de la base n'entre dans le CSS. « --font-montserrat » est posée par next/font (apps/web/app/fonts.ts).
export const FONT_STACKS: Record<Font, string> = {
  montserrat: "var(--font-montserrat), ui-sans-serif, system-ui, sans-serif",
  system: "ui-sans-serif, system-ui, sans-serif",
};

// ---------------------------------------------------------------------------
// Du thème d'une communauté aux variables CSS posées sur la page.
//
//   { primaryColor: "#006C69", theme: { "brand-secondary": "#CEAD1E" } }
//     -> { "--brand-primary": "#006C69", "--brand-secondary": "#CEAD1E", "--brand-primary-foreground": "#FFFFFF" }
//
// Seul ce qui est défini est renvoyé : tout le reste prend les valeurs par défaut de la plateforme, écrites dans
// le CSS (app/globals.css). Le JavaScript ne fait donc que SURCHARGER, il ne décide jamais d'une valeur par défaut.
//
// SÉCURITÉ : ces variables finissent dans la page (attribut style de la balise html). Une valeur venue de la base
// ne doit jamais pouvoir y glisser du CSS. Trois barrières : la contrainte SQL, le schéma Zod, et cette fonction,
// qui relit CHAQUE valeur et ne garde que « #rrggbb ». Les noms viennent d'une liste fixe, jamais de la base.
// Pour les polices (V01-20), c'est plus strict encore : la valeur écrite dans la page n'est JAMAIS celle de la base,
// mais une pile de FONT_STACKS choisie par un mot de la liste fermée (FONTS).
// ---------------------------------------------------------------------------

export type ThemeVariables = Record<`--${string}`, string>;

const estCouleur = (valeur: unknown): valeur is string => hexColorSchema.safeParse(valeur).success;

export function themeVariables(
  community: Pick<Community, "primaryColor" | "theme"> | null,
): ThemeVariables {
  if (community === null) return {};
  const variables: ThemeVariables = {};

  // primary_color est la SOURCE UNIQUE de brand-primary. La base interdit d'avoir aussi « brand-primary » dans le
  // thème ; si cela arrivait quand même, primary_color gagne.
  const principale = estCouleur(community.primaryColor)
    ? community.primaryColor
    : community.theme["brand-primary"];

  for (const role of THEME_ROLES) {
    const valeur = role === "brand-primary" ? principale : community.theme[role];
    if (estCouleur(valeur)) {
      variables[`--${role}`] = valeur;
    }
  }

  // Le texte posé sur la couleur principale (un bouton) se calcule : blanc ou noir, selon le meilleur contraste
  const fond = variables["--brand-primary"];
  if (fond !== undefined) {
    variables["--brand-primary-foreground"] = readableForeground(fond);
  }

  // Les polices : le mot de la base est relu (liste fermée), puis remplacé par une pile écrite dans le code
  for (const role of FONT_ROLES) {
    const police = fontSchema.safeParse(community.theme[role]);
    if (police.success) {
      variables[`--${role}`] = FONT_STACKS[police.data];
    }
  }
  return variables;
}

// Utile aux tests et à la console : la liste des rôles que la base accepte
export const themeRoles: readonly ThemeRole[] = THEME_ROLES;
