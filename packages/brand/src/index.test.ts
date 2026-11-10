import { contrastRatio, hexColorSchema } from "@kairo/core";
import { describe, expect, it } from "vitest";
import { kairoBrand } from "./index";

describe("marque Kaïro", () => {
  it("la couleur est un hexadécimal #rrggbb accepté par le schéma des couleurs", () => {
    expect(hexColorSchema.safeParse(kairoBrand.colors.primary).success).toBe(true);
  });

  it("le jaune est lisible avec du texte noir (AA, 4,5 : 1 au moins)", () => {
    expect(contrastRatio(kairoBrand.colors.primary, "#000000")).toBeGreaterThanOrEqual(4.5);
  });

  it("aucune couleur d'église n'est dans le paquet (décision 5) : ni le vert de Vases d'honneur ni sa variante imprimée", () => {
    const tout = JSON.stringify(kairoBrand).toUpperCase();
    for (const interdit of ["#006C69", "#00726B", "#006C67"]) {
      expect(tout).not.toContain(interdit);
    }
  });

  it("les titres et le texte sont en Montserrat", () => {
    expect(kairoBrand.fonts).toEqual({ heading: "Montserrat", body: "Montserrat" });
  });
});
