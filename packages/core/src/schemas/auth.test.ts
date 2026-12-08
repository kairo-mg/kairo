import { describe, expect, it } from "vitest";
import {
  emailLinkParamsSchema,
  loginCodeSchema,
  loginEmailSchema,
  loginPasswordSchema,
} from "./auth";

describe("loginEmailSchema", () => {
  it("met en minuscules et retire les espaces autour", () => {
    expect(loginEmailSchema.parse("  Fidele@Test.Local ")).toBe("fidele@test.local");
  });

  it.each([
    ["vide", ""],
    ["sans @", "fidele.test.local"],
    ["avec une espace au milieu", "fi dele@test.local"],
    ["trop long", `${"a".repeat(250)}@test.local`],
    ["un nombre", 42],
  ])("refuse un courriel %s", (_cas, valeur) => {
    expect(loginEmailSchema.safeParse(valeur).success).toBe(false);
  });
});

describe("loginCodeSchema", () => {
  it.each([
    ["920236", "920236"],
    ["920 236", "920236"],
    [" 920236 ", "920236"],
  ])("accepte « %s »", (saisie, attendu) => {
    expect(loginCodeSchema.parse(saisie)).toBe(attendu);
  });

  it.each(["92023", "9202367", "92023a", "", "------"])("refuse « %s »", (saisie) => {
    expect(loginCodeSchema.safeParse(saisie).success).toBe(false);
  });
});

describe("emailLinkParamsSchema", () => {
  it("accepte un lien de connexion", () => {
    expect(
      emailLinkParamsSchema.safeParse({ token_hash: "fd6f2288bb8dfcb807057d11", type: "email" })
        .success,
    ).toBe(true);
  });

  it.each([
    ["un autre type (invitation)", { token_hash: "fd6f2288bb8dfcb807057d11", type: "invite" }],
    ["un changement de mot de passe", { token_hash: "fd6f2288bb8dfcb807057d11", type: "recovery" }],
    ["un jeton trop court", { token_hash: "abc", type: "email" }],
    [
      "un jeton avec des caractères piégés",
      { token_hash: "fd6f2288bb8dfcb8<script>", type: "email" },
    ],
    ["sans jeton", { type: "email" }],
  ])("refuse %s", (_cas, parametres) => {
    expect(emailLinkParamsSchema.safeParse(parametres).success).toBe(false);
  });
});

describe("loginPasswordSchema", () => {
  it("garde le mot de passe tel quel, espaces comprises", () => {
    expect(loginPasswordSchema.parse(" mot de passe ")).toBe(" mot de passe ");
  });

  it.each([
    ["vide", ""],
    ["trop long", "a".repeat(129)],
    ["absent", null],
  ])("refuse un mot de passe %s", (_cas, valeur) => {
    expect(loginPasswordSchema.safeParse(valeur).success).toBe(false);
  });
});
