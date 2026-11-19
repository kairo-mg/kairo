import { afterEach, describe, expect, it, vi } from "vitest";
import { journaliser } from "../lib/journal";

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

  it("le MESSAGE d'une erreur n'est jamais écrit (il peut contenir un courriel)", () => {
    const erreur = Object.assign(new Error("User marie@exemple.test already registered"), {
      code: "email_exists",
      status: 422,
    });
    journaliser("activation.compte_refuse", erreur);
    expect(String(avertir.mock.calls.at(-1)?.[0])).not.toContain("marie@exemple.test");
  });
});
