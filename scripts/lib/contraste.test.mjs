import { describe, expect, it } from "vitest";
import { depuisHex, estGrandTexte, melanger, rapportContraste, seuilAA } from "./contraste.mjs";

const BLANC = [255, 255, 255];
const NOIR = [0, 0, 0];

describe("rapportContraste", () => {
  it("noir sur blanc vaut 21 : 1, dans les deux sens", () => {
    expect(rapportContraste(NOIR, BLANC)).toBeCloseTo(21, 5);
    expect(rapportContraste(BLANC, NOIR)).toBeCloseTo(21, 5);
  });

  it("une couleur sur elle-même vaut 1 : 1", () => {
    expect(rapportContraste([120, 30, 200], [120, 30, 200])).toBeCloseTo(1, 5);
  });

  it("gris #767676 sur blanc : la limite connue de 4,54 : 1", () => {
    expect(rapportContraste(depuisHex("#767676"), BLANC)).toBeCloseTo(4.54, 2);
  });

  it("vert de la charte #006C69 sur blanc", () => {
    expect(rapportContraste(depuisHex("#006C69"), BLANC)).toBeGreaterThan(6);
  });
});

describe("depuisHex", () => {
  it("lit une couleur", () => {
    expect(depuisHex("#006C69")).toEqual([0, 108, 105]);
  });

  it.each(["006C69", "#06C", "#GGGGGG", "", "#00 C69"])("refuse %s", (valeur) => {
    expect(() => depuisHex(valeur)).toThrow();
  });
});

describe("seuilAA", () => {
  it("4,5 pour un texte courant, 3 pour un grand texte", () => {
    expect(seuilAA(16, 400)).toBe(4.5);
    expect(seuilAA(24, 400)).toBe(3);
    expect(seuilAA(18.66, 700)).toBe(3);
    expect(seuilAA(18.66, 400)).toBe(4.5);
    expect(estGrandTexte(14, 700)).toBe(false);
  });
});

describe("melanger", () => {
  it("une couleur opaque ne change pas, une couleur transparente laisse le fond", () => {
    expect(melanger([10, 20, 30], 1, BLANC)).toEqual([10, 20, 30]);
    expect(melanger([10, 20, 30], 0, BLANC)).toEqual(BLANC);
  });

  it("à moitié transparent : la moyenne", () => {
    expect(melanger(NOIR, 0.5, BLANC)).toEqual([127.5, 127.5, 127.5]);
  });
});
