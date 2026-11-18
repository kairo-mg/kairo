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
const blocage = vi.hoisted(() => ({
  estBloque: vi.fn(),
  noterEchec: vi.fn(),
  effacerEchecs: vi.fn(),
  destinatairesDeLAlerte: vi.fn(),
}));
vi.mock("../lib/securite/blocage", () => blocage);
const { sendEmail } = vi.hoisted(() => ({ sendEmail: vi.fn() }));
vi.mock("../lib/email", async (original) => ({ ...(await original<object>()), sendEmail }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (cle: string, valeurs?: Record<string, string>) =>
    valeurs ? `${cle} ${JSON.stringify(valeurs)}` : cle,
}));

import { actionConnexionAdmin } from "../app/admin/connexion/actions";

const COMMUNAUTE = {
  id: "0a000000-0000-4000-8000-000000000001",
  name: "Vases d'honneur",
  cell: "ca-central",
};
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
  blocage.estBloque.mockResolvedValue(false);
  blocage.noterEchec.mockResolvedValue(false);
  blocage.effacerEchecs.mockResolvedValue(undefined);
  blocage.destinatairesDeLAlerte.mockResolvedValue([]);
  sendEmail.mockResolvedValue(undefined);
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

describe("blocage après 5 essais (V02-17)", () => {
  it("compte bloqué : refus AVANT Supabase, même avec le bon mot de passe", async () => {
    blocage.estBloque.mockResolvedValue(true);
    expect(
      await actionConnexionAdmin(INITIAL, formulaire("tresorier@test.local", "le bon")),
    ).toEqual({
      etape: "formulaire",
      erreur: "bloque",
    });
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("un échec est noté ; le 5e bloque et prévient le super admin, par courriel", async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: {},
      error: { code: "invalid_credentials", status: 400 },
    });
    blocage.noterEchec.mockResolvedValue(true);
    blocage.destinatairesDeLAlerte.mockResolvedValue([
      { email: "superadmin@test.local", prenom: "Superadmin" },
    ]);
    expect(await actionConnexionAdmin(INITIAL, formulaire("tresorier@test.local", "faux"))).toEqual(
      {
        etape: "formulaire",
        erreur: "bloque",
      },
    );
    expect(blocage.noterEchec).toHaveBeenCalledWith(
      "ca-central",
      "tresorier@test.local",
      "password",
    );
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0]![0].to).toBe("superadmin@test.local");
  });

  it("un échec avant le 5e : « identifiants », personne n'est prévenu", async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: {},
      error: { code: "invalid_credentials", status: 400 },
    });
    expect(await actionConnexionAdmin(INITIAL, formulaire("tresorier@test.local", "faux"))).toEqual(
      {
        etape: "formulaire",
        erreur: "identifiants",
      },
    );
    expect(blocage.destinatairesDeLAlerte).not.toHaveBeenCalled();
  });

  it("une connexion réussie remet le compteur à zéro", async () => {
    await actionConnexionAdmin(INITIAL, formulaire("pasteur@test.local", "le bon"));
    expect(blocage.effacerEchecs).toHaveBeenCalledWith(
      "ca-central",
      "pasteur@test.local",
      "password",
    );
  });

  it("contrôle des essais impossible : pas de connexion (fermé par défaut)", async () => {
    blocage.estBloque.mockRejectedValue(new Error("clé absente"));
    expect(await actionConnexionAdmin(INITIAL, formulaire("pasteur@test.local", "le bon"))).toEqual(
      {
        etape: "formulaire",
        erreur: "technique",
      },
    );
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("la limite de Supabase (429) n'est pas comptée comme un mauvais mot de passe", async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: {},
      error: { code: "over_request_rate_limit", status: 429 },
    });
    await actionConnexionAdmin(INITIAL, formulaire("pasteur@test.local", "x"));
    expect(blocage.noterEchec).not.toHaveBeenCalled();
  });
});
