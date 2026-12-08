import { describe, expect, it } from "vitest";
import {
  centsDepuisSaisie,
  donationOptionSchema,
  donNominatifSchema,
  formaterMontant,
  periodeSchema,
  quetesSchema,
  totalCents,
} from "./dons";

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

describe("la saisie (V07-04) et la période (V07-09)", () => {
  const a = "d0c00000-0000-4000-8000-000000000001";
  const b = "d0c00000-0000-4000-8000-000000000002";
  it("les quêtes : montants convertis en cents, une catégorie une fois", () => {
    expect(
      quetesSchema.parse({
        serviceId: a,
        methodId: b,
        lignes: [{ categoryId: a, montant: "450" }],
      }),
    ).toMatchObject({ lignes: [{ categoryId: a, montant: 45000 }] });
    expect(
      quetesSchema.safeParse({
        serviceId: a,
        methodId: b,
        lignes: [
          { categoryId: a, montant: "1" },
          { categoryId: a, montant: "2" },
        ],
      }).success,
    ).toBe(false);
    expect(quetesSchema.safeParse({ serviceId: a, methodId: b, lignes: [] }).success).toBe(false);
    expect(
      quetesSchema.safeParse({
        serviceId: a,
        methodId: b,
        lignes: [{ categoryId: a, montant: "12,345" }],
      }).success,
    ).toBe(false);
  });
  it("un don nominatif : un montant et une date valides", () => {
    const don = { personId: a, categoryId: a, methodId: b, montant: "100,00", date: "2026-11-22" };
    expect(donNominatifSchema.parse(don).montant).toBe(10000);
    expect(donNominatifSchema.safeParse({ ...don, montant: "0" }).success).toBe(false);
    expect(donNominatifSchema.safeParse({ ...don, date: "22/11/2026" }).success).toBe(false);
  });
  it("une période dans l'ordre, un an au plus", () => {
    expect(periodeSchema.safeParse({ du: "2026-01-01", au: "2026-12-31" }).success).toBe(true);
    expect(periodeSchema.safeParse({ du: "2026-12-31", au: "2026-01-01" }).success).toBe(false);
    expect(periodeSchema.safeParse({ du: "2025-01-01", au: "2026-06-01" }).success).toBe(false);
  });
});
