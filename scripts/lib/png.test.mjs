import { describe, expect, it } from "vitest";
import { dimensionsPng } from "./png.mjs";

// En-tête minimal d'un PNG de 402 x 874 pixels
function entetePng(largeur, hauteur) {
  const octets = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(octets, 0);
  octets.write("IHDR", 12, "latin1");
  octets.writeUInt32BE(largeur, 16);
  octets.writeUInt32BE(hauteur, 20);
  return octets;
}

describe("dimensionsPng", () => {
  it("lit la largeur et la hauteur", () => {
    expect(dimensionsPng(entetePng(402, 874))).toEqual({ largeur: 402, hauteur: 874 });
  });

  it("refuse un fichier qui n'est pas un PNG", () => {
    expect(() =>
      dimensionsPng(Buffer.from("pas un png du tout, juste du texte, assez long")),
    ).toThrow();
  });

  it("refuse un fichier trop court", () => {
    expect(() => dimensionsPng(Buffer.alloc(10))).toThrow();
  });
});
