import { describe, expect, it } from "vitest";
import { adresseAConfirmer, toSessionUser, verificationTotpRecente } from "./session";

const CLAIMS = {
  sub: "ab000000-0000-4000-8000-000000000001",
  aal: "aal1",
  session_id: "5e000000-0000-4000-8000-000000000001",
  role: "authenticated",
  is_anonymous: false,
  email: "connexion@test.local",
};

describe("toSessionUser", () => {
  it("garde seulement qui et le niveau d'assurance", () => {
    expect(toSessionUser(CLAIMS)).toEqual({
      userId: "ab000000-0000-4000-8000-000000000001",
      aal: "aal1",
      sessionId: "5e000000-0000-4000-8000-000000000001",
    });
  });

  it("reconnaît la double authentification (aal2)", () => {
    expect(toSessionUser({ ...CLAIMS, aal: "aal2" })?.aal).toBe("aal2");
  });

  it.each([
    ["aucune revendication", null],
    ["un objet vide", {}],
    ["un identifiant qui n'est pas un UUID", { ...CLAIMS, sub: "admin" }],
    ["un niveau d'assurance inconnu", { ...CLAIMS, aal: "aal3" }],
    ["un compte anonyme", { ...CLAIMS, is_anonymous: true }],
    ["le rôle anonyme", { ...CLAIMS, role: "anon" }],
    ["le rôle de service (clé secrète)", { ...CLAIMS, role: "service_role" }],
    ["sans session", { ...CLAIMS, session_id: undefined }],
  ])("refuse %s", (_cas, claims) => {
    expect(toSessionUser(claims)).toBeNull();
  });
});

// Lot E2 · La marque « adresse à confirmer » (connexion directe après l'inscription)
describe("adresseAConfirmer", () => {
  it("vrai seulement si app_metadata.adresse_a_confirmer vaut exactement true", () => {
    expect(adresseAConfirmer({ app_metadata: { adresse_a_confirmer: true } })).toBe(true);
    for (const claims of [
      { app_metadata: { adresse_a_confirmer: false } },
      { app_metadata: { adresse_a_confirmer: "true" } },
      { app_metadata: {} },
      { user_metadata: { adresse_a_confirmer: true } },
      null,
      undefined,
    ]) {
      expect(adresseAConfirmer(claims)).toBe(false);
    }
  });
});

// Lot E3 · Le code de l'administration est redemandé au plus tard toutes les 12 heures
describe("verificationTotpRecente", () => {
  const MAINTENANT = Date.UTC(2026, 10, 30, 12, 0, 0);
  const il_y_a = (heures: number) => MAINTENANT / 1000 - heures * 3600;
  const DOUZE_HEURES = 12 * 3600;
  it("un code vérifié il y a 2 h : récent", () => {
    const claims = {
      amr: [
        { method: "password", timestamp: il_y_a(30) },
        { method: "totp", timestamp: il_y_a(2) },
      ],
    };
    expect(verificationTotpRecente(claims, MAINTENANT, DOUZE_HEURES)).toBe(true);
  });
  it("un code de plus de 12 h, ou seulement un mot de passe ou un code par courriel : pas récent", () => {
    for (const amr of [
      [{ method: "totp", timestamp: il_y_a(13) }],
      [{ method: "password", timestamp: il_y_a(1) }],
      [{ method: "otp", timestamp: il_y_a(1) }],
      [],
    ]) {
      expect(verificationTotpRecente({ amr }, MAINTENANT, DOUZE_HEURES)).toBe(false);
    }
  });
  it("des revendications illisibles : pas récent (on redemande le code)", () => {
    for (const claims of [null, undefined, {}, { amr: "totp" }, { amr: [{ method: "totp" }] }]) {
      expect(verificationTotpRecente(claims, MAINTENANT, DOUZE_HEURES)).toBe(false);
    }
  });
});
