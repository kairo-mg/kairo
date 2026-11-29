import { describe, expect, it } from "vitest";
import { adresseAConfirmer, toSessionUser } from "./session";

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
