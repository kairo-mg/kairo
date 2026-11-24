import { beforeEach, describe, expect, it, vi } from "vitest";

// V05-08, V05-09 · Étapes exigées, étapes franchies, officialisation : toute entrée revalidée (règle 4), la base décide.
const { getServerSupabase, getActiveChurchAuthority } = vi.hoisted(() => ({
  getServerSupabase: vi.fn(),
  getActiveChurchAuthority: vi.fn(),
}));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/auth", () => ({ getActiveChurchAuthority }));

import { noterEtape, officialiser } from "../app/admin/(espace)/fideles/actions";
import { enregistrerEtapes } from "../app/admin/(espace)/statuts/actions";

const rpc = vi.fn();
const PRET = { etat: "pret" } as const;
const ID = "ae000000-0000-4000-8000-000000000009";
const EGLISE = "0c000000-0000-4000-8000-000000000001";
const form = (valeurs: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(valeurs)) for (const x of [v].flat()) f.append(k, x);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  getServerSupabase.mockResolvedValue({ rpc });
  getActiveChurchAuthority.mockResolvedValue({ eglise: { id: EGLISE } });
  rpc.mockResolvedValue({ data: null, error: null });
});

describe("enregistrerEtapes", () => {
  it("l'église ACTIVE, les étapes cochées sans doublon", async () => {
    expect(
      await enregistrerEtapes(PRET, form({ etapes: ["baptism", "tribe", "baptism"] })),
    ).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("set_membership_requirements", {
      p_church: EGLISE,
      p_keys: ["baptism", "tribe"],
    });
  });
  it("aucune case cochée : aucune étape exigée", async () => {
    await enregistrerEtapes(PRET, form({}));
    expect(rpc).toHaveBeenCalledWith("set_membership_requirements", {
      p_church: EGLISE,
      p_keys: [],
    });
  });
  it("une étape inconnue : refusée sans appeler la base", async () => {
    expect(await enregistrerEtapes(PRET, form({ etapes: "diplome" }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("la base refuse (pasteur adjoint) : « refus »", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "x" } });
    expect(await enregistrerEtapes(PRET, form({ etapes: "baptism" }))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
  });
});

describe("noterEtape", () => {
  it("noter, puis retirer", async () => {
    await noterEtape(PRET, form({ membershipId: ID, etape: "baptism", franchie: "oui" }));
    expect(rpc).toHaveBeenLastCalledWith("record_membership_step", {
      p_membership: ID,
      p_step: "baptism",
      p_done: true,
    });
    await noterEtape(PRET, form({ membershipId: ID, etape: "baptism", franchie: "non" }));
    expect(rpc).toHaveBeenLastCalledWith("record_membership_step", {
      p_membership: ID,
      p_step: "baptism",
      p_done: false,
    });
  });
  it("la tribu ne se coche pas : refusée sans appeler la base", async () => {
    expect(
      await noterEtape(PRET, form({ membershipId: ID, etape: "tribe", franchie: "oui" })),
    ).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("officialiser", () => {
  it("appelle la base avec l'appartenance", async () => {
    expect(await officialiser(PRET, form({ membershipId: ID }))).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("officialize_member", { p_membership: ID });
  });
  it("une étape manque (23514) : « formulaire » ; pas pasteur principal (42501) : « refus »", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "23514", message: "x" } });
    expect(await officialiser(PRET, form({ membershipId: ID }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "42501", message: "x" } });
    expect(await officialiser(PRET, form({ membershipId: ID }))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
  });
});
