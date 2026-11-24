import { beforeEach, describe, expect, it, vi } from "vitest";

// V05-10 · Archiver et restaurer : entrée revalidée (règle 4), confirmation exigée côté serveur, la base décide.
const { getServerSupabase } = vi.hoisted(() => ({ getServerSupabase: vi.fn() }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));

import { archiverFiche, restaurerFiche } from "../app/admin/(espace)/fideles/actions";

const rpc = vi.fn();
const PRET = { etat: "pret" } as const;
const ID = "ae000000-0000-4000-8000-000000000009";
const form = (valeurs: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(valeurs)) f.set(k, v);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  getServerSupabase.mockResolvedValue({ rpc });
  rpc.mockResolvedValue({ data: null, error: null });
});

describe("archiverFiche", () => {
  it("avec la confirmation : archive", async () => {
    expect(await archiverFiche(PRET, form({ membershipId: ID, confirmation: "oui" }))).toEqual({
      etat: "fait",
    });
    expect(rpc).toHaveBeenCalledWith("archive_membership", { p_membership: ID });
  });
  it("sans la confirmation : refusé sans appeler la base", async () => {
    expect(await archiverFiche(PRET, form({ membershipId: ID }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("la personne a encore un rôle (23503) : « lie » ; pas le droit (42501) : « refus »", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "23503", message: "x" } });
    expect(await archiverFiche(PRET, form({ membershipId: ID, confirmation: "oui" }))).toEqual({
      etat: "erreur",
      erreur: "lie",
    });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "42501", message: "x" } });
    expect(await archiverFiche(PRET, form({ membershipId: ID, confirmation: "oui" }))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
  });
});

describe("restaurerFiche", () => {
  it("restaure", async () => {
    expect(await restaurerFiche(PRET, form({ membershipId: ID }))).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("restore_membership", { p_membership: ID });
  });
  it("une fiche active existe déjà dans l'église (23505) : « deja »", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "23505", message: "x" } });
    expect(await restaurerFiche(PRET, form({ membershipId: ID }))).toEqual({
      etat: "erreur",
      erreur: "deja",
    });
  });
  it("un identifiant mal formé : refusé", async () => {
    expect(await restaurerFiche(PRET, form({ membershipId: "x" }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
});
