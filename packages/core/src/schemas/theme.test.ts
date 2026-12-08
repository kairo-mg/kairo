import { describe, expect, it } from "vitest";
import { FONTS, FONT_ROLES, THEME_ROLES, themeSchema } from "./theme";

describe("FONT_ROLES et FONTS", () => {
  // Les mêmes listes sont dans la base (kairo.is_valid_theme, migration theme_fonts) et testées par
  // community_theme_fonts.test.sql. Si vous en changez une ici, changez AUSSI la fonction SQL (nouvelle migration).
  it("deux rôles de police, distincts des rôles de couleur", () => {
    expect(FONT_ROLES).toEqual(["font-heading", "font-body"]);
    for (const role of FONT_ROLES) expect(THEME_ROLES).not.toContain(role as never);
  });

  it("la liste fermée des polices, en minuscules, sans espace ni ponctuation", () => {
    expect(FONTS).toEqual(["montserrat", "system"]);
    for (const police of FONTS) expect(police).toMatch(/^[a-z]+$/);
  });
});

describe("themeSchema : les polices", () => {
  it.each(FONTS)("accepte « %s » dans les deux rôles", (police) => {
    expect(themeSchema.safeParse({ "font-heading": police, "font-body": police }).success).toBe(
      true,
    );
  });

  it.each([
    ["une police hors de la liste", "Comic Sans MS"],
    ["une majuscule", "Montserrat"],
    ["une espace en trop", " montserrat"],
    ["du CSS glissé après la police", "montserrat; background:url(https://exemple.com/x)"],
    ["du CSS qui ferme la règle", "montserrat}body{display:none"],
    ["une variable CSS", "var(--font-montserrat)"],
    ["une couleur", "#006C69"],
    ["une chaîne vide", ""],
    ["un nombre", 1],
    ["une valeur nulle", null],
  ])("refuse %s", (_nom, valeur) => {
    expect(themeSchema.safeParse({ "font-body": valeur }).success).toBe(false);
  });

  it("refuse une police dans un rôle de couleur", () => {
    expect(themeSchema.safeParse({ "brand-secondary": "montserrat" }).success).toBe(false);
  });

  it("refuse un rôle de police inconnu", () => {
    expect(themeSchema.safeParse({ "font-title": "montserrat" }).success).toBe(false);
  });
});

describe("THEME_ROLES", () => {
  it("chaque nom est une variable CSS valide : lettres minuscules, chiffres et tirets", () => {
    for (const role of THEME_ROLES) {
      expect(role).toMatch(/^[a-z][a-z0-9-]*$/);
    }
  });

  // La même liste est dans la base (kairo.is_valid_theme) : le test pgTAP community_theme.test.sql insère un thème
  // avec tous les rôles. Si vous ajoutez ou retirez un rôle ici, changez AUSSI la fonction SQL (nouvelle migration)
  // et ce nombre : sinon le code accepterait un rôle que la base refuse, ou l'inverse.
  // 21 depuis le socle de la planche (surface-page, line, card-line ; migration planche_socle).
  it("compte vingt et un rôles, comme la base", () => {
    expect(THEME_ROLES).toHaveLength(21);
  });

  it("n'a aucun doublon", () => {
    expect(new Set(THEME_ROLES).size).toBe(THEME_ROLES.length);
  });

  it("ne contient pas le texte du bouton : il se calcule, il ne se définit pas", () => {
    expect(THEME_ROLES).not.toContain("brand-primary-foreground");
  });
});

describe("themeSchema", () => {
  it("accepte un thème vide : toutes les clés sont facultatives", () => {
    expect(themeSchema.safeParse({}).success).toBe(true);
  });

  it("accepte une communauté qui ne définit que brand-primary", () => {
    expect(themeSchema.safeParse({ "brand-primary": "#006C69" }).success).toBe(true);
  });

  it("accepte tous les rôles à la fois", () => {
    const complet = Object.fromEntries(THEME_ROLES.map((role) => [role, "#123ABC"]));
    expect(themeSchema.safeParse(complet).success).toBe(true);
  });

  it.each([
    ["une clé inconnue", { "brand-pink": "#FF00FF" }],
    ["un nom de variable CSS au lieu d'un rôle", { "--brand-primary": "#006C69" }],
    ["le texte du bouton, qui se calcule", { "brand-primary-foreground": "#FFFFFF" }],
    [
      "une clé qui tente de polluer l'objet",
      { __proto__: { "brand-primary": "#006C69" }, constructor: "x" },
    ],
    ["un nom de couleur", { "brand-primary": "red" }],
    ["une couleur rgb()", { "brand-primary": "rgb(0,0,0)" }],
    ["une couleur abrégée", { "brand-primary": "#0A0" }],
    [
      "du CSS glissé après la couleur",
      { "brand-primary": "#006C69; background:url(https://exemple.com/x)" },
    ],
    ["du CSS entre accolades", { "brand-primary": "#006C69}body{display:none" }],
    ["un nombre", { "brand-primary": 123 }],
    ["une liste", { "brand-primary": ["#006C69"] }],
    ["une valeur nulle", { "brand-primary": null }],
    ["une couleur sans dièse", { "brand-primary": "006C69" }],
  ])("refuse %s", (_nom, theme) => {
    expect(themeSchema.safeParse(theme).success).toBe(false);
  });

  it("refuse ce qui n'est pas un objet", () => {
    for (const valeur of [null, [], "#006C69", 42, undefined]) {
      expect(themeSchema.safeParse(valeur).success).toBe(false);
    }
  });
});
