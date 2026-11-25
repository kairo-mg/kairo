import { describe, expect, it } from "vitest";
import { abscisse, maximumRond, ordonnee, segments } from "./graphique";

const cadre = { largeur: 100, hauteur: 50, marge: 5 };

describe("les graphiques du tableau de bord (V07-06)", () => {
  it("un maximum d'axe rond, jamais 0", () => {
    expect(maximumRond([])).toBe(1);
    expect(maximumRond([0, null])).toBe(1);
    expect(maximumRond([3])).toBe(5);
    expect(maximumRond([186, 213])).toBe(250);
    expect(maximumRond([9480])).toBe(10000);
    expect(maximumRond([1, 2, null])).toBe(2);
  });
  it("les coordonnées : de la marge gauche à la marge droite, 0 en bas", () => {
    expect(abscisse(0, 12, cadre)).toBe(5);
    expect(abscisse(11, 12, cadre)).toBe(95);
    expect(abscisse(0, 1, cadre)).toBe(50);
    expect(ordonnee(0, 10, cadre)).toBe(45);
    expect(ordonnee(10, 10, cadre)).toBe(5);
    expect(ordonnee(-3, 10, cadre)).toBe(45);
  });
  it("une semaine sans culte coupe la ligne au lieu de tomber à 0", () => {
    expect(segments([1, null, 2, 2], 2, cadre)).toEqual(["5.0,25.0", "65.0,5.0 95.0,5.0"]);
    expect(segments([null, null], 2, cadre)).toEqual([]);
  });
});
