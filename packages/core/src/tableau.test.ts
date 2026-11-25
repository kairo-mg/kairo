import { describe, expect, it } from "vitest";
import { douziemes, ecart, lireFiltresTableau } from "./tableau";

describe("le tableau de bord (V07-05, V07-07)", () => {
  const tribu = "d1000011-0000-4000-8000-000000000001";
  it("les filtres de l'adresse, une valeur inconnue revient au défaut", () => {
    expect(lireFiltresTableau({})).toEqual({ periode: "month", tribu: undefined, type: undefined });
    expect(lireFiltresTableau({ periode: "quarter", tribu })).toMatchObject({
      periode: "quarter",
      tribu,
    });
    expect(lireFiltresTableau({ periode: "semaine", tribu: "pas-un-id", type: ["x"] })).toEqual({
      periode: "month",
      tribu: undefined,
      type: undefined,
    });
  });
  it("l'écart avec une référence", () => {
    expect(ecart(213, 206)).toBe(7);
    expect(ecart(200, 206)).toBe(-6);
    expect(ecart(213, null)).toBeNull();
  });
  it("la largeur d'une barre en douzièmes", () => {
    expect(douziemes(0, 10)).toBe(0);
    expect(douziemes(5, 0)).toBe(0);
    expect(douziemes(1, 1000)).toBe(1);
    expect(douziemes(34, 41)).toBe(10);
    expect(douziemes(50, 40)).toBe(12);
  });
});
