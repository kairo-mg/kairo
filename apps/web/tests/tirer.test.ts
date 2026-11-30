import {
  DISTANCE_MAX,
  DISTANCE_TENUE,
  SEUIL_ACTUALISER,
  distanceTiree,
  doitActualiser,
  estUnTirer,
} from "@kairo/ui/lib/tirer";
import { describe, expect, it } from "vitest";

// Lot F2 · Le calcul du geste « tirer pour actualiser » (packages/ui/src/lib/tirer.ts)
describe("distanceTiree", () => {
  it("ne bouge pas sans geste vers le bas, ni pour une valeur invalide", () => {
    expect(distanceTiree(0)).toBe(0);
    expect(distanceTiree(-40)).toBe(0);
    expect(distanceTiree(Number.NaN)).toBe(0);
  });

  it("suit le doigt avec une résistance croissante, sans jamais dépasser le maximum", () => {
    const petit = distanceTiree(40);
    expect(petit).toBeGreaterThan(0);
    expect(petit).toBeLessThan(40);
    expect(distanceTiree(80)).toBeGreaterThan(petit);
    // Les 40 pixels suivants rapportent moins que les 40 premiers
    expect(distanceTiree(80) - petit).toBeLessThan(petit);
    expect(distanceTiree(10_000)).toBeLessThan(DISTANCE_MAX);
  });

  it("un tirer franc (environ un tiers d'écran de téléphone) suffit pour actualiser ; un petit geste, non", () => {
    expect(doitActualiser(distanceTiree(260))).toBe(true);
    expect(doitActualiser(distanceTiree(60))).toBe(false);
    expect(doitActualiser(SEUIL_ACTUALISER)).toBe(true);
    // La roue reste visible pendant l'actualisation, sous le seuil (la page remonte un peu au relâcher)
    expect(DISTANCE_TENUE).toBeLessThan(SEUIL_ACTUALISER);
  });
});

describe("estUnTirer", () => {
  it("attend que le doigt ait assez bougé pour décider", () => {
    expect(estUnTirer(2, 3)).toBeNull();
  });
  it("vers le bas : oui ; vers le haut ou de côté (un carrousel) : non", () => {
    expect(estUnTirer(3, 30)).toBe(true);
    expect(estUnTirer(0, -30)).toBe(false);
    expect(estUnTirer(40, 20)).toBe(false);
  });
});
