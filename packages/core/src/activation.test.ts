import { describe, expect, it } from "vitest";
import {
  generateRecoveryCodes,
  hashRecoveryCode,
  newPasswordSchema,
  normalizeRecoveryCode,
} from "./activation";

describe("newPasswordSchema", () => {
  const schema = newPasswordSchema("nouvelle.accueil@test.local");

  it("accepte une phrase de 12 caractères ou plus, identique deux fois", () => {
    expect(
      schema.safeParse({ password: "un cantique au matin", confirmation: "un cantique au matin" })
        .success,
    ).toBe(true);
  });

  it.each([
    ["trop court (11)", { password: "a".repeat(11), confirmation: "a".repeat(11) }, "password"],
    [
      "deux saisies différentes",
      { password: "un cantique au matin", confirmation: "un cantique au soir" },
      "confirmation",
    ],
    [
      "qui contient le courriel",
      { password: "nouvelle.accueil2026", confirmation: "nouvelle.accueil2026" },
      "password",
    ],
    ["trop long", { password: "a".repeat(129), confirmation: "a".repeat(129) }, "password"],
  ])("refuse un mot de passe %s", (_cas, saisie, champ) => {
    const lu = schema.safeParse(saisie);
    expect(lu.success).toBe(false);
    expect(lu.error?.issues[0]?.path).toEqual([champ]);
  });
});

describe("codes de secours", () => {
  it("dix codes différents, « XXXXX-XXXXX », sans 0, O, 1, I ni L", () => {
    const codes = generateRecoveryCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const code of codes) expect(code).toMatch(/^[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/);
  });

  it("jamais deux fois la même série", () => {
    expect(generateRecoveryCodes()).not.toEqual(generateRecoveryCodes());
  });

  it("une saisie en minuscules ou avec une espace donne la même empreinte", async () => {
    expect(normalizeRecoveryCode(" abcde fghjk ")).toBe("ABCDEFGHJK");
    expect(await hashRecoveryCode("abcde fghjk")).toBe(await hashRecoveryCode("ABCDE-FGHJK"));
    expect(await hashRecoveryCode("ABCDE-FGHJK")).toMatch(/^[0-9a-f]{64}$/);
  });
});
