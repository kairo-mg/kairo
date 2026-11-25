import { describe, expect, it } from "vitest";
import { centsDepuisSaisie, donationOptionSchema, formaterMontant, totalCents } from "./dons";

describe("l'argent en cents (V07-02)", () => {
  it("la virgule flottante se trompe, les cents non", () => {
    expect(0.1 + 0.2).not.toBe(0.3);
    expect(totalCents([10, 20])).toBe(30);
  });
  it("lit une saisie française ou anglaise", () => {
    expect(centsDepuisSaisie("1 234,56")).toBe(123456);
    expect(centsDepuisSaisie("1234.56")).toBe(123456);
    expect(centsDepuisSaisie("50")).toBe(5000);
    expect(centsDepuisSaisie("50,5")).toBe(5050);
    expect(centsDepuisSaisie(" 20 $ ")).toBe(2000);
  });
  it("refuse zéro, le négatif, trop de décimales, le texte, plus de 1 000 000", () => {
    for (const faux of ["0", "0,00", "-5", "12,345", "douze", "", "1 000 000,01", "1e3"]) {
      expect(centsDepuisSaisie(faux)).toBeNull();
    }
    expect(centsDepuisSaisie("1 000 000")).toBe(100_000_000);
  });
  it("affiche dans la devise de l'église", () => {
    expect(formaterMontant(123456, "CAD").replace(/\s/g, " ")).toBe("1 234,56 $");
    expect(formaterMontant(5, "CAD").replace(/\s/g, " ")).toBe("0,05 $");
  });
});

describe("catégories et modes (V07-01)", () => {
  it("un nom de 1 à 60 caractères, un type connu", () => {
    expect(donationOptionSchema.parse({ kind: "category", nom: " Dîme " })).toMatchObject({
      nom: "Dîme",
      position: 0,
    });
    expect(donationOptionSchema.safeParse({ kind: "category", nom: "  " }).success).toBe(false);
    expect(donationOptionSchema.safeParse({ kind: "don", nom: "X" }).success).toBe(false);
    expect(donationOptionSchema.safeParse({ kind: "method", nom: "X", id: "x" }).success).toBe(
      false,
    );
  });
});
