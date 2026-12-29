import { describe, expect, it } from "vitest";
import { ecart, lireFiltresTableau, pourcentageBarre } from "./tableau";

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
  it("la longueur exacte d'une barre, en pourcentage", () => {
    expect(pourcentageBarre(0, 10)).toBe(0);
    expect(pourcentageBarre(5, 0)).toBe(0);
    expect(pourcentageBarre(1, 1000)).toBe(1);
    expect(pourcentageBarre(2, 9)).toBe(22.2);
    expect(pourcentageBarre(50, 40)).toBe(100);
    // 200 $ et 660 $ sur 5 520 $ : avant, les deux barres avaient la même longueur
    expect(pourcentageBarre(20000, 552000)).toBe(3.6);
    expect(pourcentageBarre(66000, 552000)).toBe(12);
  });
});
