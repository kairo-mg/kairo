import { beforeEach, describe, expect, it, vi } from "vitest";

// V02-07 · L'action de connexion : validation, AUCUNE révélation de l'existence d'un courriel, vérification de la fiche
// dans la communauté. Supabase Auth est remplacé ; le vrai parcours (courriel lu dans Mailpit) est un test de parcours
// Playwright (e2e/connexion-code.spec.ts).
const { getServerSupabase, getCurrentCommunity, findPersonInCommunity, headers, redirect } =
  vi.hoisted(() => ({
    getServerSupabase: vi.fn(),
    getCurrentCommunity: vi.fn(),
    findPersonInCommunity: vi.fn(),
    headers: vi.fn(),
    redirect: vi.fn((chemin: string) => {
      throw new Error(`redirect:${chemin}`);
    }),
  }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/community", () => ({ getCurrentCommunity }));
vi.mock("../lib/auth", () => ({ findPersonInCommunity }));
vi.mock("next/headers", () => ({ headers }));
vi.mock("next/navigation", () => ({ redirect }));

import { actionConnexion } from "../app/(auth)/connexion/actions";

const COMMUNAUTE = { id: "0a000000-0000-4000-8000-000000000001", name: "Vases d'honneur" };
const auth = {
  signInWithOtp: vi.fn(),
  verifyOtp: vi.fn(),
  signOut: vi.fn(async () => ({ error: null })),
};

function formulaire(champs: Record<string, string>) {
  const f = new FormData();
  for (const [nom, valeur] of Object.entries(champs)) f.set(nom, valeur);
  return f;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  getServerSupabase.mockResolvedValue({ auth });
  getCurrentCommunity.mockResolvedValue(COMMUNAUTE);
  headers.mockResolvedValue(new Headers({ host: "vdh.localhost:3000" }));
  auth.signInWithOtp.mockResolvedValue({ data: {}, error: null });
});

describe("étape 1 : demander un code", () => {
  it("envoie le code SANS créer de compte, avec un lien qui revient sur cette communauté", async () => {
    const etat = await actionConnexion(
      { etape: "courriel" },
      formulaire({ intention: "courriel", email: " Fidele@Test.Local " }),
    );
    expect(etat).toEqual({ etape: "code", email: "fidele@test.local" });
    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      email: "fidele@test.local",
      options: {
        shouldCreateUser: false,
        emailRedirectTo: "http://vdh.localhost:3000/auth/confirmer",
      },
    });
  });

  it.each([
    ["courriel inconnu", { code: "otp_disabled", status: 422 }],
    ["limite d'envoi atteinte", { code: "over_email_send_rate_limit", status: 429 }],
    ["panne", { code: "unexpected_failure", status: 500 }],
  ])(
    "%s : EXACTEMENT la même réponse qu'un courriel connu (rien n'est révélé)",
    async (_cas, erreur) => {
      auth.signInWithOtp.mockResolvedValue({ data: {}, error: erreur });
      const etat = await actionConnexion(
        { etape: "courriel" },
        formulaire({ intention: "courriel", email: "inconnu@test.local" }),
      );
      expect(etat).toEqual({ etape: "code", email: "inconnu@test.local" });
    },
  );

  it("une exception de Supabase donne aussi la même réponse", async () => {
    auth.signInWithOtp.mockRejectedValue(new Error("réseau"));
    const etat = await actionConnexion(
      { etape: "courriel" },
      formulaire({ intention: "courriel", email: "fidele@test.local" }),
    );
    expect(etat).toEqual({ etape: "code", email: "fidele@test.local" });
  });

  it("le journal ne contient jamais le courriel", async () => {
    auth.signInWithOtp.mockResolvedValue({ data: {}, error: { code: "otp_disabled" } });
    await actionConnexion(
      { etape: "courriel" },
      formulaire({ intention: "courriel", email: "secret@test.local" }),
    );
    const journal = JSON.stringify(vi.mocked(console.warn).mock.calls);
    expect(journal).toContain("otp_disabled");
    expect(journal).not.toContain("secret@test.local");
  });

  it.each(["", "pas-un-courriel", "a b@test.local"])(
    "refuse un courriel invalide %j, sans appeler Supabase",
    async (email) => {
      const etat = await actionConnexion(
        { etape: "courriel" },
        formulaire({ intention: "courriel", email }),
      );
      expect(etat).toEqual({ etape: "courriel", erreur: "courriel" });
      expect(auth.signInWithOtp).not.toHaveBeenCalled();
    },
  );

  it("sans communauté (adresse inconnue) : erreur technique, rien n'est envoyé", async () => {
    getServerSupabase.mockResolvedValue(null);
    const etat = await actionConnexion(
      { etape: "courriel" },
      formulaire({ intention: "courriel", email: "fidele@test.local" }),
    );
    expect(etat).toEqual({ etape: "courriel", erreur: "technique" });
  });
});

describe("étape 2 : vérifier le code", () => {
  const code = (valeur: string) =>
    formulaire({ intention: "code", email: "fidele@test.local", code: valeur });

  it("code juste et fiche dans la communauté : direction l'accueil", async () => {
    auth.verifyOtp.mockResolvedValue({
      data: { user: { id: "ab000000-0000-4000-8000-000000000009" } },
      error: null,
    });
    findPersonInCommunity.mockResolvedValue({
      id: "ad000000-0000-4000-8000-000000000009",
      firstName: "Fidèle",
    });
    await expect(
      actionConnexion({ etape: "code", email: "fidele@test.local" }, code("920 236")),
    ).rejects.toThrow("redirect:/");
    expect(auth.verifyOtp).toHaveBeenCalledWith({
      email: "fidele@test.local",
      token: "920236",
      type: "email",
    });
    expect(findPersonInCommunity).toHaveBeenCalledWith(
      { auth },
      COMMUNAUTE.id,
      "ab000000-0000-4000-8000-000000000009",
    );
  });

  it("code juste mais AUCUNE fiche dans cette communauté : déconnecté aussitôt", async () => {
    auth.verifyOtp.mockResolvedValue({
      data: { user: { id: "ab000000-0000-4000-8000-00000000000b" } },
      error: null,
    });
    findPersonInCommunity.mockResolvedValue(null);
    const etat = await actionConnexion(
      { etape: "code", email: "fidele@test.local" },
      code("920236"),
    );
    expect(etat).toEqual({ etape: "code", email: "fidele@test.local", erreur: "fiche" });
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(redirect).not.toHaveBeenCalled();
  });

  it("code refusé par Supabase : erreur « code », pas de redirection", async () => {
    auth.verifyOtp.mockResolvedValue({ data: { user: null }, error: { code: "otp_expired" } });
    const etat = await actionConnexion(
      { etape: "code", email: "fidele@test.local" },
      code("111111"),
    );
    expect(etat).toEqual({ etape: "code", email: "fidele@test.local", erreur: "code" });
    expect(findPersonInCommunity).not.toHaveBeenCalled();
  });

  it.each(["12345", "abcdef", "1234567", ""])(
    "refuse un code mal formé %j, sans appeler Supabase",
    async (valeur) => {
      const etat = await actionConnexion(
        { etape: "code", email: "fidele@test.local" },
        code(valeur),
      );
      expect(etat).toEqual({ etape: "code", email: "fidele@test.local", erreur: "code" });
      expect(auth.verifyOtp).not.toHaveBeenCalled();
    },
  );

  it("un courriel trafiqué dans le champ caché ramène à la première étape", async () => {
    const etat = await actionConnexion(
      { etape: "code", email: "fidele@test.local" },
      formulaire({ intention: "code", email: "pas un courriel", code: "920236" }),
    );
    expect(etat).toEqual({ etape: "courriel", erreur: "courriel" });
    expect(auth.verifyOtp).not.toHaveBeenCalled();
  });
});

describe("intention", () => {
  it("« retour » ramène à la première étape, sans erreur", async () => {
    const etat = await actionConnexion(
      { etape: "code", email: "fidele@test.local" },
      formulaire({ intention: "retour" }),
    );
    expect(etat).toEqual({ etape: "courriel" });
  });

  it("une intention inconnue ne fait rien d'autre", async () => {
    const etat = await actionConnexion({ etape: "courriel" }, formulaire({ intention: "pirate" }));
    expect(etat).toEqual({ etape: "courriel" });
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
    expect(auth.verifyOtp).not.toHaveBeenCalled();
  });
});
