import { beforeEach, describe, expect, it, vi } from "vitest";

// V05-05 · « Clore le suivi » : l'entrée est revalidée (règle 4), la base décide (close_absence_alert).
const { getServerSupabase } = vi.hoisted(() => ({ getServerSupabase: vi.fn() }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));

import { cloreSuivi } from "../app/admin/(espace)/suivi/actions";

const rpc = vi.fn();
const PRET = { etat: "pret" } as const;
const formulaire = (membershipId: string) => {
  const f = new FormData();
  f.set("membershipId", membershipId);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  getServerSupabase.mockResolvedValue({ rpc });
  rpc.mockResolvedValue({ data: 1, error: null });
});

describe("cloreSuivi", () => {
  it("clôt le suivi de l'appartenance donnée", async () => {
    expect(await cloreSuivi(PRET, formulaire("ae000000-0000-4000-8000-000000000009"))).toEqual({
      etat: "fait",
    });
    expect(rpc).toHaveBeenCalledWith("close_absence_alert", {
      p_membership: "ae000000-0000-4000-8000-000000000009",
    });
  });
  it("un identifiant mal formé : refusé sans appeler la base", async () => {
    expect(await cloreSuivi(PRET, formulaire("pas-un-uuid"))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("la base refuse (hors périmètre, sans double authentification) : « refus »", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "x" } });
    expect(await cloreSuivi(PRET, formulaire("ae000000-0000-4000-8000-000000000009"))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
  });
  it("sans client de base : erreur technique", async () => {
    getServerSupabase.mockResolvedValue(null);
    expect(await cloreSuivi(PRET, formulaire("ae000000-0000-4000-8000-000000000009"))).toEqual({
      etat: "erreur",
      erreur: "technique",
    });
  });
});
