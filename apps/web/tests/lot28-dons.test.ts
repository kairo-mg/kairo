import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot 28 · Les catégories de dons et les modes de paiement (V07-01) : Zod avant la base (règle 4), la base décide des
// droits (trésorier, pasteur, super admin, aal2, module Dons) et l'écran traduit son refus.
const { getServerSupabase, verifierAccesAdmin, journaliserErreur } = vi.hoisted(() => ({
  getServerSupabase: vi.fn(),
  verifierAccesAdmin: vi.fn(),
  journaliserErreur: vi.fn(),
}));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/admin/acces", () => ({ verifierAccesAdmin }));
vi.mock("../lib/journal", () => ({ journaliserErreur, journaliser: vi.fn() }));

import { enregistrerOption, retirerOption } from "../app/admin/(espace)/dons/actions";

const EGLISE = "0c000000-0000-4000-8000-000000000001";
const OPTION = "d0c00000-0000-4000-8000-000000000001";
const PRET = { etat: "pret" } as const;
const rpc = vi.fn();
const form = (valeurs: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(valeurs)) f.set(k, v);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  rpc.mockResolvedValue({ data: OPTION, error: null });
  getServerSupabase.mockResolvedValue({ rpc });
  verifierAccesAdmin.mockResolvedValue({ ok: true, eglise: { id: EGLISE } });
});

describe("catégories et modes de paiement (V07-01)", () => {
  it("ajouter une catégorie : l'église active, le nom nettoyé", async () => {
    expect(
      await enregistrerOption(PRET, form({ kind: "category", nom: "  Missions ", position: "3" })),
    ).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("save_donation_option", {
      p_church: EGLISE,
      p_kind: "category",
      p_name: "Missions",
      p_position: 3,
      p_id: undefined,
    });
  });
  it("renommer un mode de paiement (avec son id)", async () => {
    await enregistrerOption(PRET, form({ kind: "method", nom: "Chèque", id: OPTION }));
    expect(rpc).toHaveBeenCalledWith(
      "save_donation_option",
      expect.objectContaining({ p_id: OPTION, p_kind: "method" }),
    );
  });
  it("un nom vide, trop long ou un type inconnu : refusé avant la base", async () => {
    for (const v of <Record<string, string>[]>[
      { kind: "category", nom: " " },
      { kind: "category", nom: "x".repeat(61) },
      { kind: "don", nom: "X" },
    ]) {
      expect(await enregistrerOption(PRET, form(v))).toEqual({
        etat: "erreur",
        erreur: "formulaire",
      });
    }
    expect(rpc).not.toHaveBeenCalled();
  });
  it("la base refuse : un doublon, un rôle sans droit", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "23505", message: "doublon" } });
    expect(await enregistrerOption(PRET, form({ kind: "category", nom: "Dîme" }))).toEqual({
      etat: "erreur",
      erreur: "deja",
    });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "42501", message: "refus" } });
    expect(await enregistrerOption(PRET, form({ kind: "category", nom: "Autre" }))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
  });
  it("sans accès à l'administration : refus, la base n'est pas appelée", async () => {
    verifierAccesAdmin.mockResolvedValue({ ok: false });
    expect(await enregistrerOption(PRET, form({ kind: "category", nom: "Dîme" }))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("retirer : un identifiant valide", async () => {
    expect(await retirerOption(PRET, form({ kind: "category", id: OPTION }))).toEqual({
      etat: "fait",
    });
    expect(rpc).toHaveBeenCalledWith("archive_donation_option", {
      p_church: EGLISE,
      p_kind: "category",
      p_id: OPTION,
    });
    expect(await retirerOption(PRET, form({ kind: "category", id: "x" }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
  });
});
