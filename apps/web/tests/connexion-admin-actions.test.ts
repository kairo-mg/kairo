import { beforeEach, describe, expect, it, vi } from "vitest";

// V02-08 · Connexion de l'administration : un seul message pour un compte inconnu ou un mauvais mot de passe, et un
// rôle d'administration exigé dans cette communauté (sinon la session est fermée).
const { getServerSupabase, getCurrentCommunity, findAdminChurchIds } = vi.hoisted(() => ({
  getServerSupabase: vi.fn(),
  getCurrentCommunity: vi.fn(),
  findAdminChurchIds: vi.fn(),
}));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/community", () => ({ getCurrentCommunity }));
vi.mock("../lib/auth", () => ({ findAdminChurchIds }));

import { actionConnexionAdmin } from "../app/admin/connexion/actions";

const COMMUNAUTE = { id: "0a000000-0000-4000-8000-000000000001", name: "Vases d'honneur" };
const auth = { signInWithPassword: vi.fn(), signOut: vi.fn(async () => ({ error: null })) };
const formulaire = (email: string, password: string) => {
  const f = new FormData();
  f.set("email", email);
  f.set("password", password);
  return f;
};
const INITIAL = { etape: "formulaire" as const };

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  getServerSupabase.mockResolvedValue({ auth });
  getCurrentCommunity.mockResolvedValue(COMMUNAUTE);
  auth.signInWithPassword.mockResolvedValue({ data: {}, error: null });
  findAdminChurchIds.mockResolvedValue(["0c000000-0000-4000-8000-000000000001"]);
});

describe("actionConnexionAdmin", () => {
  it("mot de passe juste et rôle d'administration : connecté", async () => {
    const etat = await actionConnexionAdmin(
      INITIAL,
      formulaire(" Pasteur@Test.Local ", "mot de passe"),
    );
    expect(etat).toEqual({ etape: "connecte" });
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: "pasteur@test.local",
      password: "mot de passe",
    });
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it.each([
    ["compte inconnu", { code: "invalid_credentials", status: 400 }],
    ["mauvais mot de passe", { code: "invalid_credentials", status: 400 }],
    ["courriel non confirmé", { code: "email_not_confirmed", status: 400 }],
  ])("%s : le MÊME message (« identifiants »)", async (_cas, erreur) => {
    auth.signInWithPassword.mockResolvedValue({ data: {}, error: erreur });
    expect(await actionConnexionAdmin(INITIAL, formulaire("x@test.local", "y"))).toEqual({
      etape: "formulaire",
      erreur: "identifiants",
    });
  });

  it("trop d'essais (429) : message technique, qui ne dit rien du compte", async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: {},
      error: { code: "over_request_rate_limit", status: 429 },
    });
    expect(await actionConnexionAdmin(INITIAL, formulaire("x@test.local", "y"))).toEqual({
      etape: "formulaire",
      erreur: "technique",
    });
  });

  it.each([
    ["courriel invalide", "pas-un-courriel", "mot"],
    ["mot de passe vide", "pasteur@test.local", ""],
  ])("%s : « identifiants », sans appeler Supabase", async (_cas, email, password) => {
    expect(await actionConnexionAdmin(INITIAL, formulaire(email, password))).toEqual({
      etape: "formulaire",
      erreur: "identifiants",
    });
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("aucun rôle d'administration dans cette communauté : session fermée, « accès »", async () => {
    findAdminChurchIds.mockResolvedValue([]);
    expect(await actionConnexionAdmin(INITIAL, formulaire("fidele@test.local", "mot"))).toEqual({
      etape: "formulaire",
      erreur: "acces",
    });
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("le journal ne contient ni le courriel ni le mot de passe", async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: {},
      error: { code: "invalid_credentials", status: 400 },
    });
    await actionConnexionAdmin(INITIAL, formulaire("secret@test.local", "MotDePasseSecret"));
    const journal = JSON.stringify(vi.mocked(console.warn).mock.calls);
    expect(journal).toContain("invalid_credentials");
    expect(journal).not.toContain("secret@test.local");
    expect(journal).not.toContain("MotDePasseSecret");
  });
});
