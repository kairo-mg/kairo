import { describe, expect, it } from "vitest";
import { MASQUES_TELEPHONE, comparerPixels, dansUnMasque } from "./comparer-png.mjs";

// Socle de la planche · le calcul d'écart de pnpm compare:planche
const image = (largeur, hauteur, [r, g, b]) => {
  const pixels = new Uint8Array(largeur * hauteur * 4);
  for (let i = 0; i < pixels.length; i += 4) pixels.set([r, g, b, 255], i);
  return pixels;
};

describe("comparerPixels", () => {
  it("deux images identiques : aucun écart", () => {
    const a = image(4, 3, [10, 20, 30]);
    expect(comparerPixels(a, a.slice(), { largeur: 4, hauteur: 3 })).toMatchObject({
      differents: 0,
      total: 12,
      ratio: 0,
    });
  });

  it("un petit écart d'anticrénelage ne compte pas ; un vrai écart, si", () => {
    const a = image(2, 1, [100, 100, 100]);
    const b = a.slice();
    b.set([120, 100, 100, 255], 0); // 20 : sous le seuil
    b.set([200, 100, 100, 255], 4); // 100 : au-dessus
    const r = comparerPixels(a, b, { largeur: 2, hauteur: 1 });
    expect(r.differents).toBe(1);
    expect(r.ratio).toBe(0.5);
    expect([...r.diff.slice(4, 8)]).toEqual([230, 30, 40, 255]);
  });

  it("les zones masquées ne comptent pas, ni dans le total", () => {
    const a = image(4, 4, [0, 0, 0]);
    const b = image(4, 4, [255, 255, 255]);
    const r = comparerPixels(a, b, { largeur: 4, hauteur: 4, masques: [[0, 0, 4, 2]] });
    expect(r.total).toBe(8);
    expect(r.differents).toBe(8);
  });

  it("refuse deux images de tailles différentes", () => {
    expect(() =>
      comparerPixels(image(2, 2, [0, 0, 0]), image(3, 2, [0, 0, 0]), { largeur: 2, hauteur: 2 }),
    ).toThrow(/Tailles différentes/);
  });
});

describe("masques du téléphone", () => {
  it("couvrent la barre d'état et l'indicateur du bas, pas le contenu", () => {
    expect(dansUnMasque(200, 20, MASQUES_TELEPHONE)).toBe(true);
    expect(dansUnMasque(200, 865, MASQUES_TELEPHONE)).toBe(true);
    expect(dansUnMasque(200, 400, MASQUES_TELEPHONE)).toBe(false);
  });
});
