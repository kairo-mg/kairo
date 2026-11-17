import { describe, expect, it } from "vitest";
import { FONT_STACKS, themeVariables } from "./theme";

describe("themeVariables", () => {
  it("sans communauté : aucune variable (page neutre)", () => {
    expect(themeVariables(null)).toEqual({});
  });

  it("sans aucune couleur : aucune variable, tout prend les valeurs par défaut du CSS", () => {
    expect(themeVariables({ primaryColor: null, theme: {} })).toEqual({});
  });

  it("une communauté qui ne définit que primary_color : sa couleur et le texte du bouton", () => {
    expect(themeVariables({ primaryColor: "#006C69", theme: {} })).toEqual({
      "--brand-primary": "#006C69",
      "--brand-primary-foreground": "#FFFFFF",
    });
  });

  it("une couleur principale claire reçoit du texte noir", () => {
    expect(
      themeVariables({ primaryColor: "#FFCC00", theme: {} })["--brand-primary-foreground"],
    ).toBe("#000000");
  });

  it("les noms des variables sont EXACTEMENT les clés du JSON, précédées de deux tirets", () => {
    const variables = themeVariables({
      primaryColor: null,
      theme: { "brand-secondary": "#CEAD1E", "surface-muted": "#D6D1CE", "accent-3": "#009ADE" },
    });
    expect(variables["--brand-secondary"]).toBe("#CEAD1E");
    expect(variables["--surface-muted"]).toBe("#D6D1CE");
    expect(variables["--accent-3"]).toBe("#009ADE");
  });

  it("brand-primary peut venir du thème quand primary_color est vide", () => {
    expect(
      themeVariables({ primaryColor: null, theme: { "brand-primary": "#5B2A86" } })[
        "--brand-primary"
      ],
    ).toBe("#5B2A86");
  });

  it("si les DEUX existent, primary_color gagne (la base l'interdit, mais le code se protège)", () => {
    const variables = themeVariables({
      primaryColor: "#006C69",
      theme: { "brand-primary": "#FF0000" },
    });
    expect(variables["--brand-primary"]).toBe("#006C69");
  });

  it("l'ordre est toujours le même, quel que soit l'ordre des clés dans la base", () => {
    const a = themeVariables({
      primaryColor: "#006C69",
      theme: { "accent-1": "#111111", "brand-secondary": "#222222" },
    });
    const b = themeVariables({
      primaryColor: "#006C69",
      theme: { "brand-secondary": "#222222", "accent-1": "#111111" },
    });
    expect(Object.keys(a)).toEqual(Object.keys(b));
  });

  describe("polices (V01-20)", () => {
    it("un mot de la liste devient la pile de polices écrite dans le code", () => {
      expect(
        themeVariables({
          primaryColor: null,
          theme: { "font-heading": "montserrat", "font-body": "system" },
        }),
      ).toEqual({
        "--font-heading": FONT_STACKS.montserrat,
        "--font-body": FONT_STACKS.system,
      });
    });

    it("sans police : aucune variable, la police par défaut du CSS s'applique", () => {
      const variables = themeVariables({ primaryColor: "#006C69", theme: {} });
      expect(variables["--font-heading"]).toBeUndefined();
      expect(variables["--font-body"]).toBeUndefined();
    });

    it("chaque pile ne contient que des noms de polices et la variable de next/font", () => {
      for (const pile of Object.values(FONT_STACKS)) {
        expect(pile).toMatch(/^(var\(--font-[a-z]+\), )?ui-sans-serif, system-ui, sans-serif$/);
      }
    });

    it.each([
      "Comic Sans MS",
      "Montserrat",
      "montserrat; background:url(https://exemple.com/x)",
      "montserrat}body{display:none",
      "var(--font-montserrat)",
      "__proto__",
      "constructor",
      "",
    ])("jette la police %j : la valeur de la base n'entre jamais dans la page", (piege) => {
      const variables = themeVariables({
        primaryColor: null,
        theme: { "font-body": piege } as never,
      });
      expect(variables).toEqual({});
    });
  });

  describe("sécurité : rien d'autre qu'une couleur ne sort", () => {
    // Même si la base et Zod laissaient passer une valeur piégée, cette fonction la jette
    const pieges = [
      "red",
      "#006C69; background:url(https://exemple.com/x)",
      "#006C69}body{display:none",
      "url(javascript:alert(1))",
      "expression(alert(1))",
      "#006C69 !important",
      "#GGGGGG",
      "",
    ];

    it.each(pieges)("jette la valeur %j", (piege) => {
      const variables = themeVariables({
        primaryColor: null,
        theme: { "brand-secondary": piege } as never,
      });
      expect(variables).toEqual({});
    });

    it("ne produit que des noms de la liste, même si le thème contient autre chose", () => {
      const variables = themeVariables({
        primaryColor: "#006C69",
        theme: { "--x": "#FFFFFF", "brand-pink": "#FF00FF", constructor: "#FFFFFF" } as never,
      });
      expect(Object.keys(variables).sort()).toEqual([
        "--brand-primary",
        "--brand-primary-foreground",
      ]);
    });

    it("jette aussi une couleur principale piégée", () => {
      expect(themeVariables({ primaryColor: "red; x:y", theme: {} })).toEqual({});
    });

    it("toutes les valeurs produites sont des couleurs #rrggbb, rien d'autre", () => {
      const variables = themeVariables({
        primaryColor: "#006C69",
        theme: { "brand-secondary": "#CEAD1E", surface: "#FFFFFF", "accent-6": "#B1C431" },
      });
      for (const [nom, valeur] of Object.entries(variables)) {
        expect(nom).toMatch(/^--[a-z0-9-]+$/);
        expect(valeur).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
    });
  });
});
