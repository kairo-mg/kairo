import { afterEach, describe, expect, it, vi } from "vitest";
import { journaliser, journaliserException, masquerSecrets } from "../lib/journal";

// Le journal des actions : de quoi diagnostiquer (code, statut HTTP), jamais de donnée personnelle.
describe("journaliser", () => {
  const avertir = vi.spyOn(console, "warn").mockImplementation(() => {});
  afterEach(() => avertir.mockClear());
  const derniere = () => JSON.parse(String(avertir.mock.calls.at(-1)?.[0])) as unknown;

  it("une erreur de Supabase : son code ET son statut HTTP", () => {
    journaliser("activation.compte_refuse", { code: "email_exists", status: 422 });
    expect(derniere()).toEqual({
      evenement: "activation.compte_refuse",
      code: "email_exists",
      status: 422,
    });
  });

  it("une clé refusée par Supabase (sans code) : le statut 401 suffit à le voir", () => {
    journaliser("activation.compte_refuse", { status: 401 });
    expect(derniere()).toEqual({
      evenement: "activation.compte_refuse",
      code: "inconnu",
      status: 401,
    });
  });

  it("un texte (« exception », nom d'erreur) : comme avant, sans statut", () => {
    journaliser("admin.totp_refuse", "exception");
    expect(derniere()).toEqual({ evenement: "admin.totp_refuse", code: "exception" });
    journaliser("x", undefined);
    expect(derniere()).toEqual({ evenement: "x", code: "inconnu" });
  });

  it("le message est écrit NETTOYÉ : ni courriel, ni clé, ni jeton, ni longue suite de caractères", () => {
    journaliser("activation.compte_refuse", {
      code: "x",
      message:
        "User marie@exemple.test failed with sb_secret_abc123 and eyJhbGciOi.eyJzdWIi.sig, jeton " +
        "a".repeat(43),
      etape: "creation_compte",
    });
    const texte = String(avertir.mock.calls.at(-1)?.[0]);
    for (const secret of ["marie@exemple.test", "sb_secret_abc123", "eyJhbGciOi", "a".repeat(43)])
      expect(texte).not.toContain(secret);
    expect(derniere()).toMatchObject({ etape: "creation_compte" });
    expect(texte).toContain("[courriel]");
  });

  it("un message trop long est coupé (200 caractères)", () => {
    expect(masquerSecrets("mot ".repeat(100))).toHaveLength(200);
  });

  it("une exception : son nom, son message et l'étape", () => {
    journaliserException("activation.exception", new TypeError("fetch failed"), "connexion");
    expect(derniere()).toEqual({
      evenement: "activation.exception",
      code: "TypeError",
      etape: "connexion",
      message: "fetch failed",
    });
  });
});
