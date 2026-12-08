import { describe, expect, it } from "vitest";
import { themeRowSchema, themeRowsSchema, toCommunity } from "./community";

const ligne = {
  id: "0a000000-0000-4000-8000-000000000001",
  slug: "vdh",
  name: "Vases d'honneur",
  logo_path: "communities/0a000000-0000-4000-8000-000000000001/logo.png",
  primary_color: "#006C69",
  default_locale: "fr",
  theme: {},
  cell: "ca-central",
};

describe("themeRowSchema", () => {
  it("accepte une communauté complète", () => {
    expect(themeRowSchema.safeParse(ligne).success).toBe(true);
  });

  it("accepte un logo et une couleur vides (cas de la communauté test)", () => {
    expect(
      themeRowSchema.safeParse({ ...ligne, logo_path: null, primary_color: null }).success,
    ).toBe(true);
  });

  it.each([
    ["couleur sans dièse", { primary_color: "006C69" }],
    ["couleur en toutes lettres", { primary_color: "red" }],
    ["couleur abrégée", { primary_color: "#0A0" }],
    ["langue inconnue", { default_locale: "de" }],
    ["identifiant qui n'est pas un UUID", { id: "pas-un-uuid" }],
    ["nom vide", { name: "" }],
    ["logo qui remonte dans les dossiers", { logo_path: "communities/../secret.png" }],
    ["logo avec une barre au début", { logo_path: "/communities/a/logo.png" }],
    ["logo qui est un lien", { logo_path: "https://exemple.com/logo.png" }],
    ["logo avec un espace", { logo_path: "communities/a b/logo.png" }],
  ])("refuse : %s", (_nom, changement) => {
    expect(themeRowSchema.safeParse({ ...ligne, ...changement }).success).toBe(false);
  });

  it("refuse une colonne manquante", () => {
    const sansSlug = Object.fromEntries(Object.entries(ligne).filter(([cle]) => cle !== "slug"));
    expect(themeRowSchema.safeParse(sansSlug).success).toBe(false);
  });
});

describe("themeRowsSchema", () => {
  it("accepte zéro ou une ligne, pas deux", () => {
    expect(themeRowsSchema.safeParse([]).success).toBe(true);
    expect(themeRowsSchema.safeParse([ligne]).success).toBe(true);
    expect(themeRowsSchema.safeParse([ligne, ligne]).success).toBe(false);
  });

  it("refuse autre chose qu'une liste", () => {
    expect(themeRowsSchema.safeParse(null).success).toBe(false);
    expect(themeRowsSchema.safeParse(ligne).success).toBe(false);
  });
});

describe("toCommunity", () => {
  it("passe en camelCase et garde les valeurs vides", () => {
    expect(
      toCommunity(themeRowSchema.parse({ ...ligne, logo_path: null, primary_color: null })),
    ).toEqual({
      id: ligne.id,
      slug: "vdh",
      name: "Vases d'honneur",
      logoPath: null,
      primaryColor: null,
      defaultLocale: "fr",
      theme: {},
      cell: "ca-central",
    });
  });
});

describe("themeRowSchema : la cellule (décision 24)", () => {
  it.each([
    ["absente", undefined],
    ["vide", ""],
    ["en majuscules", "CA-CENTRAL"],
    ["une adresse au lieu d'une région", "https://abc.supabase.co"],
    ["avec un tiret final", "ca-"],
    ["nulle", null],
  ])("refuse une cellule %s", (_cas, cell) => {
    expect(themeRowSchema.safeParse({ ...ligne, cell }).success).toBe(false);
  });
});
