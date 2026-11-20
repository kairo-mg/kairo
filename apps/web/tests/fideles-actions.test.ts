import { beforeEach, describe, expect, it, vi } from "vitest";

// V03-12 · Assigner une tribu : formulaire validé (Zod) AVANT la base ; « aucune » devient null ; la base décide.
const { getServerSupabase } = vi.hoisted(() => ({ getServerSupabase: vi.fn() }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));

import { assignerTribu } from "../app/admin/(espace)/fideles/actions";

const APPARTENANCE = "ae000000-0000-4000-8000-000000000009";
const TRIBU = "d1000000-0000-4000-8000-000000000002";
const rpc = vi.fn();
const PRET = { etat: "pret" } as const;
function formulaire(champs: Record<string, string>) {
  const f = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) f.set(cle, valeur);
  return f;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  getServerSupabase.mockResolvedValue({ rpc });
  rpc.mockResolvedValue({ data: null, error: null });
});

describe("assignerTribu", () => {
  it("une tribu : assign_tribe", async () => {
    expect(
      await assignerTribu(PRET, formulaire({ membershipId: APPARTENANCE, tribu: TRIBU })),
    ).toEqual({
      etat: "fait",
    });
    expect(rpc).toHaveBeenCalledWith("assign_tribe", {
      p_membership: APPARTENANCE,
      p_tribe: TRIBU,
    });
  });
  it("« aucune » : null (la personne n'a plus de tribu)", async () => {
    await assignerTribu(PRET, formulaire({ membershipId: APPARTENANCE, tribu: "aucune" }));
    expect(rpc).toHaveBeenCalledWith("assign_tribe", { p_membership: APPARTENANCE, p_tribe: null });
  });
  it("une valeur trafiquée : refusée avant la base", async () => {
    expect(
      await assignerTribu(PRET, formulaire({ membershipId: APPARTENANCE, tribu: "Tribu 1" })),
    ).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("la base refuse (42501 : un rôle qui n'assigne pas) : « refus »", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(
      await assignerTribu(PRET, formulaire({ membershipId: APPARTENANCE, tribu: TRIBU })),
    ).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
  });
});
