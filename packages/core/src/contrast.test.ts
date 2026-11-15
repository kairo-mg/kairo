import { describe, expect, it } from "vitest";
import { BLANC, NOIR, contrastRatio, hexVersRgb, readableForeground } from "./contrast";

describe("contrastRatio", () => {
  it("noir sur blanc vaut 21 : 1, dans les deux sens", () => {
    expect(contrastRatio(NOIR, BLANC)).toBeCloseTo(21, 5);
    expect(contrastRatio(BLANC, NOIR)).toBeCloseTo(21, 5);
  });

  it("une couleur sur elle-même vaut 1 : 1", () => {
    expect(contrastRatio("#7832C8", "#7832C8")).toBeCloseTo(1, 5);
  });

  it("le gris #767676 sur blanc : la limite connue de 4,54 : 1", () => {
    expect(contrastRatio("#767676", BLANC)).toBeCloseTo(4.54, 2);
  });

  it("valeurs mesurées en V01-21 : vert de la charte et doré sur blanc", () => {
    expect(contrastRatio("#006C69", BLANC)).toBeCloseTo(6.27, 2);
    expect(contrastRatio("#CEAD1E", BLANC)).toBeCloseTo(2.18, 2);
    expect(contrastRatio("#CEAD1E", "#006C69")).toBeCloseTo(2.87, 2);
  });

  it("ignore les majuscules", () => {
    expect(contrastRatio("#006c69", "#ffffff")).toBeCloseTo(
      contrastRatio("#006C69", "#FFFFFF"),
      10,
    );
  });

  it.each(["006C69", "#06C", "#GGGGGG", "", "red", "#006C69;", "#00 C69"])(
    "refuse la couleur %j",
    (valeur) => {
      expect(() => contrastRatio(valeur, BLANC)).toThrow();
    },
  );
});

describe("hexVersRgb", () => {
  it("lit une couleur", () => {
    expect(hexVersRgb("#006C69")).toEqual([0, 108, 105]);
  });
});

describe("readableForeground", () => {
  it("un fond sombre prend du blanc", () => {
    expect(readableForeground("#006C69")).toBe(BLANC);
    expect(readableForeground("#000000")).toBe(BLANC);
    expect(readableForeground("#5B2A86")).toBe(BLANC);
  });

  it("un fond clair prend du noir", () => {
    expect(readableForeground("#FFFFFF")).toBe(NOIR);
    expect(readableForeground("#CEAD1E")).toBe(NOIR); // le doré est trop clair pour du texte blanc
    expect(readableForeground("#FFCC00")).toBe(NOIR);
  });

  it("le choix atteint au moins 4,5 : 1 sur chaque couleur de la charte", () => {
    for (const fond of [
      "#006C69",
      "#128C7E",
      "#075E54",
      "#CEAD1E",
      "#B01E29",
      "#E60065",
      "#CD3C14",
      "#527EDB",
      "#FFCC00",
    ]) {
      expect(contrastRatio(fond, readableForeground(fond))).toBeGreaterThanOrEqual(4.5);
    }
  });
});
