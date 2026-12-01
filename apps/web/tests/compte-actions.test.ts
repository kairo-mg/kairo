import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot G2 · « Mon compte » : profil (sans effacer le sexe ni la date de naissance), mot de passe et codes de secours
// après le code de l'application ; entrées revalidées (règle 4).
const { getServerSupabase, verifierAccesAdmin, getCurrentCommunity, verifierCodeTotp } = vi.hoisted(
  () => ({
    getServerSupabase: vi.fn(),
    verifierAccesAdmin: vi.fn(),
    getCurrentCommunity: vi.fn(),
    verifierCodeTotp: vi.fn(),
  }),
);
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/admin/acces", () => ({ verifierAccesAdmin }));
vi.mock("../lib/community", () => ({ getCurrentCommunity }));
vi.mock("../lib/securite/code-totp", () => ({ verifierCodeTotp }));

import {
  changerMonMotDePasse,
  modifierMonProfil,
  nouveauxCodesDeSecours,
} from "../app/admin/(espace)/compte/actions";

const rpc = vi.fn();
const updateUser = vi.fn();
const PRET = { etat: "pret" } as const;
const form = (valeurs: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(valeurs)) f.set(k, v);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  getServerSupabase.mockResolvedValue({
    rpc,
    auth: {
      getUser: async () => ({ data: { user: { email: "pasteur@test.local" } } }),
      updateUser,
    },
  });
  verifierAccesAdmin.mockResolvedValue({
    ok: true,
    eglise: { id: "0c000000-0000-4000-8000-000000000001" },
  });
  getCurrentCommunity.mockResolvedValue({
    id: "0a000000-0000-4000-8000-000000000001",
    cell: "ca-central",
  });
  verifierCodeTotp.mockResolvedValue("ok");
  rpc.mockResolvedValue({ data: null, error: null });
  updateUser.mockResolvedValue({ error: null });
});

describe("modifierMonProfil", () => {
  it("garde le sexe et la date de naissance de la fiche", async () => {
    rpc.mockResolvedValueOnce({
      data: [{ sex: "female", birth_date: "1980-04-12" }],
      error: null,
    });
    expect(
      await modifierMonProfil(PRET, form({ firstName: " Marie ", lastName: "Test", phone: "" })),
    ).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenLastCalledWith("update_my_profile", {
      p_community: "0a000000-0000-4000-8000-000000000001",
      p_first_name: "Marie",
      p_last_name: "Test",
      p_sex: "female",
      p_birth_date: "1980-04-12",
    });
  });
  it("un nom vide : refusé sans appeler la base", async () => {
    expect(await modifierMonProfil(PRET, form({ firstName: " ", lastName: "Test" }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("changerMonMotDePasse", () => {
  const valide = {
    code: "123456",
    password: "un cantique au matin",
    confirmation: "un cantique au matin",
  };
  it("après le bon code : le mot de passe change", async () => {
    expect(await changerMonMotDePasse(PRET, form(valide))).toEqual({ etat: "fait" });
    expect(verifierCodeTotp).toHaveBeenCalledWith(
      expect.anything(),
      "ca-central",
      "pasteur@test.local",
      "123456",
    );
    expect(updateUser).toHaveBeenCalledWith({ password: "un cantique au matin" });
  });
  it("code incorrect : « refus » ; trop d'essais : « lie » ; rien ne change", async () => {
    verifierCodeTotp.mockResolvedValueOnce("code");
    expect(await changerMonMotDePasse(PRET, form(valide))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
    verifierCodeTotp.mockResolvedValueOnce("bloque");
    expect(await changerMonMotDePasse(PRET, form(valide))).toEqual({
      etat: "erreur",
      erreur: "lie",
    });
    expect(updateUser).not.toHaveBeenCalled();
  });
  it("mots de passe différents ou trop courts : refusé avant le code", async () => {
    expect(
      await changerMonMotDePasse(PRET, form({ ...valide, confirmation: "autre chose longue" })),
    ).toEqual({ etat: "erreur", erreur: "formulaire" });
    expect(
      await changerMonMotDePasse(
        PRET,
        form({ ...valide, password: "court", confirmation: "court" }),
      ),
    ).toEqual({ etat: "erreur", erreur: "formulaire" });
    expect(verifierCodeTotp).not.toHaveBeenCalled();
  });
});

describe("nouveauxCodesDeSecours", () => {
  it("après le bon code : 10 codes, enregistrés hachés", async () => {
    const etat = await nouveauxCodesDeSecours(PRET, form({ code: "123456" }));
    expect(etat.etat).toBe("codes");
    if (etat.etat === "codes") expect(etat.codes).toHaveLength(10);
    const [nom, args] = rpc.mock.calls[0]!;
    expect(nom).toBe("store_recovery_codes");
    expect(
      (args as { p_code_hashes: string[] }).p_code_hashes.every((h) => /^[0-9a-f]{64}$/.test(h)),
    ).toBe(true);
  });
  it("code incorrect : aucun code créé", async () => {
    verifierCodeTotp.mockResolvedValueOnce("code");
    expect(await nouveauxCodesDeSecours(PRET, form({ code: "123456" }))).toEqual({
      etat: "erreur",
      erreur: "code",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
});
