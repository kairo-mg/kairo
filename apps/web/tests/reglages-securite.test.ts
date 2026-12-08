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
// La clé secrète : vérifier l'ancien mot de passe, retirer la marque « provisoire »
const admin = vi.hoisted(() => ({
  rpc: vi.fn(),
  auth: { admin: { updateUserById: vi.fn() } },
}));
vi.mock("../lib/supabase/admin", () => ({ createAdminClient: () => admin }));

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
  auth.getUser.mockResolvedValue({ data: { user: { id: "u1", email: "fidele@test.local" } } });
  auth.signInWithOtp.mockResolvedValue({ error: null });
  auth.verifyOtp.mockResolvedValue({ error: null });
  auth.updateUser.mockResolvedValue({ error: null });
  blocage.estBloque.mockResolvedValue(false);
  blocage.noterEchec.mockResolvedValue(false);
  // Par défaut : un mot de passe déjà CHOISI (my_password_state)
  rpc.mockImplementation(async (nom: string) =>
    nom === "my_password_state" ? { data: "choisi", error: null } : { data: null, error: null },
  );
  admin.rpc.mockResolvedValue({ data: true, error: null });
  admin.auth.admin.updateUserById.mockResolvedValue({ error: null });
});
const aucunMotDePasse = () =>
  rpc.mockImplementation(async (nom: string) =>
    nom === "my_password_state" ? { data: "aucun", error: null } : { data: null, error: null },
  );
const NOUVEAU = { password: "un cantique au matin", confirmation: "un cantique au matin" };

// Décision 35 · Le premier se crée sans code ; un mot de passe choisi se change avec l'ancien
describe("actionMotDePasse : créer, puis changer", () => {
  it("aucun mot de passe choisi : créé directement, sans code ; la marque « provisoire » est retirée", async () => {
    aucunMotDePasse();
    expect(
      await actionMotDePasse({ etape: "debut" }, form({ intention: "creer", ...NOUVEAU })),
    ).toEqual({ etape: "fait" });
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
    expect(admin.rpc).not.toHaveBeenCalled();
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "un cantique au matin" });
    expect(admin.auth.admin.updateUserById).toHaveBeenCalledWith("u1", {
      app_metadata: { mot_de_passe_provisoire: false },
    });
  });

  it("un mot de passe choisi : l'intention « creer » ne suffit pas, l'ancien est exigé", async () => {
    expect(
      await actionMotDePasse({ etape: "debut" }, form({ intention: "creer", ...NOUVEAU })),
    ).toEqual({ etape: "debut", erreur: "actuel" });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("le bon ancien mot de passe : vérifié par le serveur pour CE compte, puis changé", async () => {
    expect(
      await actionMotDePasse(
        { etape: "debut" },
        form({ intention: "changer", actuel: "l'ancien mot de passe", ...NOUVEAU }),
      ),
    ).toEqual({ etape: "fait" });
    expect(admin.rpc).toHaveBeenCalledWith("verify_user_password", {
      p_user: "u1",
      p_password: "l'ancien mot de passe",
    });
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "un cantique au matin" });
    expect(blocage.effacerEchecs).toHaveBeenCalledWith("ca", "fidele@test.local", "password");
  });

  it("un mauvais ancien mot de passe : rien n'est changé ; le 5e bloque", async () => {
    admin.rpc.mockResolvedValue({ data: false, error: null });
    const essai = form({ intention: "changer", actuel: "pas le bon", ...NOUVEAU });
    expect(await actionMotDePasse({ etape: "debut" }, essai)).toEqual({
      etape: "debut",
      erreur: "actuel",
    });
    blocage.noterEchec.mockResolvedValueOnce(true);
    expect(await actionMotDePasse({ etape: "debut" }, essai)).toEqual({
      etape: "debut",
      erreur: "bloque",
    });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("bloqué : l'ancien n'est même pas vérifié", async () => {
    blocage.estBloque.mockResolvedValue(true);
    expect(
      await actionMotDePasse(
        { etape: "debut" },
        form({ intention: "changer", actuel: "x", ...NOUVEAU }),
      ),
    ).toEqual({ etape: "debut", erreur: "bloque" });
    expect(admin.rpc).not.toHaveBeenCalled();
  });

  it("un compte sans courriel (adresse interne) : jamais de code par courriel", async () => {
    auth.getUser.mockResolvedValue({
      data: { user: { id: "u1", email: "abc@sans-courriel.invalid" } },
    });
    expect(await actionMotDePasse({ etape: "debut" }, form({ intention: "code" }))).toEqual({
      etape: "debut",
      erreur: "technique",
    });
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });
});

describe("actionMotDePasse : oublié, avec un code par courriel", () => {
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
