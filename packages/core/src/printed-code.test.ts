import { describe, expect, it } from "vitest";
import {
  PRINTED_CODE_LENGTH,
  generatePrintedCode,
  printedCodeSchema,
  registrationRequestReviewSchema,
} from "./printed-code";

describe("code du QR imprimé (décision 36)", () => {
  it("22 caractères base64url, accepté par le schéma (et par la contrainte de la base)", () => {
    for (let i = 0; i < 50; i++) {
      const code = generatePrintedCode();
      expect(code).toHaveLength(PRINTED_CODE_LENGTH);
      expect(printedCodeSchema.safeParse(code).success).toBe(true);
    }
  });

  it("jamais deux fois le même", () => {
    const codes = new Set(Array.from({ length: 200 }, generatePrintedCode));
    expect(codes.size).toBe(200);
  });

  it("refuse un code trop court, trop long ou avec d'autres caractères", () => {
    for (const faux of ["abc", "a".repeat(23), `${"a".repeat(21)}/`, `${"a".repeat(21)} `]) {
      expect(printedCodeSchema.safeParse(faux).success).toBe(false);
    }
  });

  it("la décision de l'accueil : un identifiant et valider ou refuser", () => {
    const id = "0c000000-0000-4000-8000-000000000001";
    expect(
      registrationRequestReviewSchema.safeParse({ requestId: id, decision: "valider" }).success,
    ).toBe(true);
    expect(
      registrationRequestReviewSchema.safeParse({ requestId: id, decision: "oui" }).success,
    ).toBe(false);
    expect(
      registrationRequestReviewSchema.safeParse({ requestId: "x", decision: "refuser" }).success,
    ).toBe(false);
  });
});
