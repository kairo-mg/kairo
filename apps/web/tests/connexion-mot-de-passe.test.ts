import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot E4 · Se connecter avec son mot de passe (facultatif) : la même réponse pour un courriel inconnu, sans mot de
// passe ou un mot de passe faux ; 5 essais bloquent ; la fiche dans CETTE communauté est exigée.
const { getServerSupabase, getCurrentCommunity, findPersonInCommunity, headers } = vi.hoisted(
  () => ({
    getServerSupabase: vi.fn(),
    getCurrentCommunity: vi.fn(),
    findPersonInCommunity: vi.fn(),
    headers: vi.fn(),
  }),
);
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/community", () => ({ getCurrentCommunity }));
vi.mock("../lib/auth", () => ({ findPersonInCommunity }));
vi.mock("next/headers", () => ({ headers }));
const blocage = vi.hoisted(() => ({
  estBloque: vi.fn(),
  noterEchec: vi.fn(),
  effacerEchecs: vi.fn(),
}));
vi.mock("../lib/securite/blocage", () => blocage);
const admin = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("../lib/supabase/admin", () => ({ createAdminClient: () => admin }));

import { actionConnexion } from "../app/(auth)/connexion/actions";

const auth = { signInWithPassword: vi.fn(), signOut: vi.fn(async () => ({ error: null })) };
const form = (champs: Record<string, string>) => {
  const f = new FormData();
  for (const [nom, valeur] of Object.entries(champs)) f.set(nom, valeur);
  return f;
};
const COURRIEL = { etape: "courriel" } as const;

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  getServerSupabase.mockResolvedValue({ auth });
  getCurrentCommunity.mockResolvedValue({ id: "0a000000-0000-4000-8000-000000000001", cell: "ca" });
  blocage.estBloque.mockResolvedValue(false);
  blocage.noterEchec.mockResolvedValue(false);
  auth.signInWithPassword.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
  findPersonInCommunity.mockResolvedValue({ id: "p1" });
  admin.rpc.mockResolvedValue({ data: null, error: null });
});

describe("connexion par mot de passe", () => {
  it("le bouton « avec mon mot de passe » ouvre l'étape, sans rien appeler", async () => {
    expect(await actionConnexion(COURRIEL, form({ intention: "modeMotDePasse" }))).toEqual({
      etape: "motDePasse",
    });
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });
  it("le bon mot de passe et une fiche : connecté", async () => {
    expect(
      await actionConnexion(
        COURRIEL,
        form({
          intention: "motDePasse",
          identifiant: " Fidele@Test.Local ",
          password: "un cantique au matin",
        }),
      ),
    ).toEqual({ etape: "connecte" });
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: "fidele@test.local",
      password: "un cantique au matin",
    });
    expect(blocage.effacerEchecs).toHaveBeenCalled();
  });
  it("un mauvais mot de passe : « identifiants » (jamais d'indice), noté ; le 5e bloque", async () => {
    auth.signInWithPassword.mockResolvedValue({ data: {}, error: { code: "invalid_credentials" } });
    const essai = form({ intention: "motDePasse", identifiant: "a@test.local", password: "x" });
    expect(await actionConnexion(COURRIEL, essai)).toEqual({
      etape: "motDePasse",
      erreur: "identifiants",
    });
    blocage.noterEchec.mockResolvedValueOnce(true);
    expect(await actionConnexion(COURRIEL, essai)).toEqual({
      etape: "motDePasse",
      erreur: "bloque",
    });
  });
  it("déjà bloqué : Supabase n'est pas appelé", async () => {
    blocage.estBloque.mockResolvedValue(true);
    expect(
      await actionConnexion(
        COURRIEL,
        form({ intention: "motDePasse", identifiant: "a@test.local", password: "x" }),
      ),
    ).toEqual({ etape: "motDePasse", erreur: "bloque" });
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });
  it("sans fiche dans cette communauté : déconnecté aussitôt", async () => {
    findPersonInCommunity.mockResolvedValue(null);
    expect(
      await actionConnexion(
        COURRIEL,
        form({ intention: "motDePasse", identifiant: "a@test.local", password: "x" }),
      ),
    ).toEqual({ etape: "motDePasse", erreur: "fiche" });
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  // Décision 35 · Avec son numéro de téléphone
  it("un numéro : la clé secrète retrouve le compte de CETTE communauté, puis Supabase vérifie le mot de passe", async () => {
    admin.rpc.mockResolvedValue({ data: "uuid@sans-courriel.invalid", error: null });
    expect(
      await actionConnexion(
        COURRIEL,
        form({ intention: "motDePasse", identifiant: "(450) 555-0142", password: "un cantique" }),
      ),
    ).toEqual({ etape: "connecte" });
    expect(admin.rpc).toHaveBeenCalledWith("login_email_for_phone", {
      p_community: "0a000000-0000-4000-8000-000000000001",
      p_phone: "(450) 555-0142",
    });
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: "uuid@sans-courriel.invalid",
      password: "un cantique",
    });
    // Le blocage compte par COMPTE : « +1 450… » et « (450)… » partagent le même compteur
    expect(blocage.estBloque).toHaveBeenCalledWith("ca", "uuid@sans-courriel.invalid", "password");
  });
  it("un numéro bloqué : le mot de passe n'est même pas essayé", async () => {
    admin.rpc.mockResolvedValue({ data: "uuid@sans-courriel.invalid", error: null });
    blocage.estBloque.mockResolvedValue(true);
    expect(
      await actionConnexion(
        COURRIEL,
        form({ intention: "motDePasse", identifiant: "+1 450 555 0142", password: "x" }),
      ),
    ).toEqual({ etape: "motDePasse", erreur: "bloque" });
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });
  it("un numéro inconnu : la MÊME réponse qu'un mot de passe faux, et l'essai compte", async () => {
    expect(
      await actionConnexion(
        COURRIEL,
        form({ intention: "motDePasse", identifiant: "450 555 0199", password: "x" }),
      ),
    ).toEqual({ etape: "motDePasse", erreur: "identifiants" });
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
    expect(blocage.noterEchec).toHaveBeenCalledWith("ca", "tel:4505550199", "password");
  });
  it("ni courriel ni numéro : « identifiants », rien n'est appelé", async () => {
    expect(
      await actionConnexion(
        COURRIEL,
        form({ intention: "motDePasse", identifiant: "bonjour", password: "x" }),
      ),
    ).toEqual({ etape: "motDePasse", erreur: "identifiants" });
    expect(admin.rpc).not.toHaveBeenCalled();
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });
});
