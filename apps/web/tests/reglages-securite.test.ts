import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot E4 · Le mot de passe facultatif du fidèle (après un code reçu par courriel) et ses appareils connectés.
const { getServerSupabase, getCurrentCommunity, headers } = vi.hoisted(() => ({
  getServerSupabase: vi.fn(),
  getCurrentCommunity: vi.fn(),
  headers: vi.fn(),
}));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/community", () => ({ getCurrentCommunity }));
vi.mock("next/headers", () => ({ headers }));
const blocage = vi.hoisted(() => ({
  estBloque: vi.fn(),
  noterEchec: vi.fn(),
  effacerEchecs: vi.fn(),
}));
vi.mock("../lib/securite/blocage", () => blocage);

import {
  actionMotDePasse,
  deconnecterMonAppareil,
} from "../app/(fidele)/moi/reglages/securite-actions";

const auth = {
  getUser: vi.fn(),
  signInWithOtp: vi.fn(),
  verifyOtp: vi.fn(),
  updateUser: vi.fn(),
};
const rpc = vi.fn();
const form = (champs: Record<string, string>) => {
  const f = new FormData();
  for (const [nom, valeur] of Object.entries(champs)) f.set(nom, valeur);
  return f;
};
const MDP = {
  code: "123456",
  password: "un cantique au matin",
  confirmation: "un cantique au matin",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  getServerSupabase.mockResolvedValue({ auth, rpc });
  getCurrentCommunity.mockResolvedValue({ id: "c", cell: "ca" });
  headers.mockResolvedValue(new Headers({ host: "vdh.localhost:3000" }));
  auth.getUser.mockResolvedValue({ data: { user: { email: "fidele@test.local" } } });
  auth.signInWithOtp.mockResolvedValue({ error: null });
  auth.verifyOtp.mockResolvedValue({ error: null });
  auth.updateUser.mockResolvedValue({ error: null });
  blocage.estBloque.mockResolvedValue(false);
  blocage.noterEchec.mockResolvedValue(false);
  rpc.mockResolvedValue({ data: null, error: null });
});

describe("actionMotDePasse", () => {
  it("d'abord un code, envoyé au courriel DE LA SESSION (jamais du formulaire)", async () => {
    expect(
      await actionMotDePasse(
        { etape: "debut" },
        form({ intention: "code", email: "autre@test.local" }),
      ),
    ).toEqual({ etape: "code" });
    expect(auth.signInWithOtp).toHaveBeenCalledWith(
      expect.objectContaining({ email: "fidele@test.local" }),
    );
  });
  it("le bon code puis un mot de passe valable : enregistré", async () => {
    expect(
      await actionMotDePasse({ etape: "code" }, form({ intention: "motDePasse", ...MDP })),
    ).toEqual({
      etape: "fait",
    });
    expect(auth.verifyOtp).toHaveBeenCalledWith({
      email: "fidele@test.local",
      token: "123456",
      type: "email",
    });
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "un cantique au matin" });
  });
  it("un mauvais code : rien n'est changé ; le 5e bloque", async () => {
    auth.verifyOtp.mockResolvedValue({ error: { code: "otp_expired" } });
    expect(
      await actionMotDePasse({ etape: "code" }, form({ intention: "motDePasse", ...MDP })),
    ).toEqual({
      etape: "code",
      erreur: "code",
    });
    blocage.noterEchec.mockResolvedValueOnce(true);
    expect(
      await actionMotDePasse({ etape: "code" }, form({ intention: "motDePasse", ...MDP })),
    ).toEqual({
      etape: "code",
      erreur: "bloque",
    });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });
  it("un mot de passe trop court ou contenant le courriel : refusé avant le code", async () => {
    expect(
      await actionMotDePasse(
        { etape: "code" },
        form({ intention: "motDePasse", code: "123456", password: "court", confirmation: "court" }),
      ),
    ).toEqual({ etape: "code", erreur: "formulaire" });
    expect(
      await actionMotDePasse(
        { etape: "code" },
        form({
          intention: "motDePasse",
          code: "123456",
          password: "fidele-motdepasse",
          confirmation: "fidele-motdepasse",
        }),
      ),
    ).toEqual({ etape: "code", erreur: "formulaire" });
    expect(auth.verifyOtp).not.toHaveBeenCalled();
  });
});

describe("deconnecterMonAppareil", () => {
  it("un identifiant de session valable : la base décide", async () => {
    const id = "a1000000-0000-4000-8000-000000000001";
    expect(await deconnecterMonAppareil({ etat: "pret" }, form({ sessionId: id }))).toEqual({
      etat: "fait",
    });
    expect(rpc).toHaveBeenCalledWith("revoke_my_device", { p_session: id });
  });
  it("un identifiant invalide : refusé sans appeler la base", async () => {
    expect(await deconnecterMonAppareil({ etat: "pret" }, form({ sessionId: "x" }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
});
