import { describe, expect, it } from "vitest";
import fr from "../../../packages/i18n/messages/fr.json";
import { lireSectionsLegales } from "../app/(legal)/sections";

describe("pages légales : les textes de fr.json", () => {
  it.each([
    ["confidentialite", fr.legal.confidentialite.sections, 14],
    ["conditions", fr.legal.conditions.sections, 14],
  ] as const)("%s : chaque section a un titre et au moins un bloc", (_page, brut, nombre) => {
    const sections = lireSectionsLegales(brut);
    expect(sections).toHaveLength(nombre);
    for (const section of sections) {
      expect(section.titre.length).toBeGreaterThan(0);
      expect(section.blocs.length).toBeGreaterThan(0);
    }
  });

  it("garde l'ordre du fichier, paragraphes et listes compris", () => {
    const [premiere, deuxieme] = lireSectionsLegales(fr.legal.confidentialite.sections);
    expect(premiere?.id).toBe("responsable");
    expect(deuxieme?.blocs.map((b) => b.type)).toEqual(["texte", "liste", "texte"]);
  });

  it("nomme les fournisseurs hors du Canada et le lieu de conservation", () => {
    const fournisseurs = lireSectionsLegales(fr.legal.confidentialite.sections).find(
      (s) => s.id === "fournisseurs",
    );
    const texte = JSON.stringify(fournisseurs);
    for (const mot of ["Montréal", "Resend", "Irlande", "Sentry", "Allemagne"]) {
      expect(texte).toContain(mot);
    }
  });
});

describe("pages légales : une forme inattendue fait échouer la page", () => {
  it.each([
    ["rien", undefined],
    ["aucune section", {}],
    ["section sans titre", { a: { p1: "Texte" } }],
    ["section vide", { a: { titre: "Titre" } }],
    ["liste vide", { a: { titre: "Titre", liste: {} } }],
    ["nombre", { a: { titre: "Titre", p1: 3 } }],
    ["liste avec un nombre", { a: { titre: "Titre", liste: { x: "Oui", y: 2 } } }],
  ])("%s", (_cas, brut) => {
    expect(() => lireSectionsLegales(brut)).toThrow();
  });
});
