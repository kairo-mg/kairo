import { describe, expect, it } from "vitest";
import { tailleDuBonjour } from "../lib/fidele";

// V06-02 · « Bonjour, prénom » sur une seule ligne : la taille baisse par paliers, puis le texte est coupé (« … »).
describe("tailleDuBonjour", () => {
  it.each([
    ["Bonjour, Grâce", "text-greeting"],
    ["Bonjour, Jean-Baptiste", "text-title"],
    ["Bonjour, Marie-Emmanuelle-Christelle", "text-item"],
  ])("%s : %s", (texte, attendu) => {
    expect(tailleDuBonjour(texte)).toBe(attendu);
  });
  it("avec la lampe de la série, les paliers baissent (« Bonjour, Lectrice » en plus petit)", () => {
    expect(tailleDuBonjour("Bonjour, Lectrice")).toBe("text-greeting");
    expect(tailleDuBonjour("Bonjour, Lectrice", true)).toBe("text-title");
    expect(tailleDuBonjour("Bonjour, Grâce", true)).toBe("text-greeting");
  });
  it("compte les caractères, pas les octets (« É » vaut un)", () => {
    expect(tailleDuBonjour("Bonjour, Élisabéthé")).toBe("text-title");
  });
});
