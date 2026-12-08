import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot E2 · Confirmer son adresse après une connexion directe : le code part TOUJOURS à l'adresse du compte connecté
// (jamais une adresse saisie), il doit rouvrir LE MÊME compte, les essais faux sont bloqués comme à la connexion, et
// seule la clé secrète retire la marque.
const mocks = vi.hoisted(() => ({
  getServerSupabase: vi.fn(),
  createAdminClient: vi.fn(),
  estBloque: vi.fn(),
  noterEchec: vi.fn(),
  effacerEchecs: vi.fn(),
}));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase: mocks.getServerSupabase }));
vi.mock("../lib/supabase/admin", () => ({ createAdminClient: mocks.createAdminClient }));
vi.mock("../lib/community", () => ({
  getCurrentCommunity: async () => ({ id: "0a000000-0000-4000-8000-000000000001", cell: "ca" }),
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "vdh.localhost:3000" }),
}));
vi.mock("../lib/securite/blocage", () => ({
  estBloque: mocks.estBloque,
  noterEchec: mocks.noterEchec,
  effacerEchecs: mocks.effacerEchecs,
}));
import {
  confirmerAdresse,
  envoyerCodeConfirmation,
} from "../app/(fidele)/confirmer-adresse-actions";

const MOI = "ab0000ff-0000-4000-8000-000000000001";
const auth = {
  getClaims: vi.fn(),
  signInWithOtp: vi.fn(),
  verifyOtp: vi.fn(),
  refreshSession: vi.fn(),
};
const updateUserById = vi.fn();
const claims = (aConfirmer: boolean) => ({
  data: {
    claims: {
      sub: MOI,
      email: "grace.k@exemple.test",
      app_metadata: { adresse_a_confirmer: aConfirmer },
    },
  },
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
  mocks.getServerSupabase.mockResolvedValue({ auth });
  mocks.createAdminClient.mockReturnValue({ auth: { admin: { updateUserById } } });
  mocks.estBloque.mockResolvedValue(false);
  mocks.noterEchec.mockResolvedValue(false);
  auth.getClaims.mockResolvedValue(claims(true));
  auth.signInWithOtp.mockResolvedValue({ error: null });
  auth.verifyOtp.mockResolvedValue({ data: { user: { id: MOI } }, error: null });
  auth.refreshSession.mockResolvedValue({ error: null });
  updateUserById.mockResolvedValue({ error: null });
});

describe("envoyerCodeConfirmation", () => {
  it("le code part à l'adresse du compte connecté, sans créer de compte", async () => {
    expect(await envoyerCodeConfirmation()).toBe("envoye");
    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      email: "grace.k@exemple.test",
      options: {
        shouldCreateUser: false,
        emailRedirectTo: "http://vdh.localhost:3000/auth/confirmer",
      },
    });
  });
  it("un envoi trop rapproché (la connexion directe en compte un) : « réessayez dans une minute »", async () => {
    auth.signInWithOtp.mockResolvedValue({
      error: { status: 429, code: "over_email_send_rate_limit", message: "x" },
    });
    expect(await envoyerCodeConfirmation()).toBe("attendre");
  });
  it("adresse déjà confirmée : rien n'est envoyé", async () => {
    auth.getClaims.mockResolvedValue(claims(false));
    expect(await envoyerCodeConfirmation()).toBe("technique");
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });
});

describe("confirmerAdresse", () => {
  it("le bon code : la marque est retirée par la clé secrète, la session relue", async () => {
    expect(await confirmerAdresse("123456")).toBe("confirme");
    expect(auth.verifyOtp).toHaveBeenCalledWith({
      email: "grace.k@exemple.test",
      token: "123456",
      type: "email",
    });
    expect(updateUserById).toHaveBeenCalledWith(MOI, {
      app_metadata: { adresse_a_confirmer: false },
    });
    expect(auth.refreshSession).toHaveBeenCalled();
    expect(mocks.effacerEchecs).toHaveBeenCalled();
  });
  it("un code mal formé n'atteint pas Supabase (Zod, règle 4)", async () => {
    for (const code of ["12", "abcdef", null, 123456]) {
      expect(await confirmerAdresse(code)).toBe("code");
    }
    expect(auth.verifyOtp).not.toHaveBeenCalled();
  });
  it("un faux code : essai compté, marque gardée", async () => {
    auth.verifyOtp.mockResolvedValue({ data: { user: null }, error: { code: "otp_expired" } });
    expect(await confirmerAdresse("123456")).toBe("code");
    expect(mocks.noterEchec).toHaveBeenCalled();
    expect(updateUserById).not.toHaveBeenCalled();
  });
  it("un code qui ouvrirait un AUTRE compte : refusé, marque gardée", async () => {
    auth.verifyOtp.mockResolvedValue({
      data: { user: { id: "ab0000ff-0000-4000-8000-000000000002" } },
      error: null,
    });
    expect(await confirmerAdresse("123456")).toBe("code");
    expect(updateUserById).not.toHaveBeenCalled();
  });
  it("trop d'essais : bloqué, Supabase n'est pas appelé", async () => {
    mocks.estBloque.mockResolvedValue(true);
    expect(await confirmerAdresse("123456")).toBe("bloque");
    expect(auth.verifyOtp).not.toHaveBeenCalled();
  });
});
