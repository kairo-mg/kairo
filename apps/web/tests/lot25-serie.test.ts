import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot 25 · La série de présences (V06-21) : la pause pour un voyage et la reprise. Zod avant la base (règle 4) ; la base
// décide du reste (la personne connectée, durée maximale, une pause à la fois) et l'écran traduit son refus.
const { getServerSupabase, journaliserErreur } = vi.hoisted(() => ({
  getServerSupabase: vi.fn(),
  journaliserErreur: vi.fn(),
}));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/journal", () => ({ journaliserErreur, journaliser: vi.fn() }));

import { mettreEnPause, reprendre } from "../app/(fidele)/serie/actions";

const EGLISE = "0c000000-0000-4000-8000-000000000003";
const PRET = { etat: "pret" } as const;
const rpc = vi.fn();
const form = (valeurs: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(valeurs)) f.set(k, v);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  rpc.mockResolvedValue({ data: "id", error: null });
  getServerSupabase.mockResolvedValue({ rpc });
});

describe("mettre la série en pause (V06-21)", () => {
  it("la date de retour va à la base", async () => {
    expect(await mettreEnPause(PRET, form({ churchId: EGLISE, jusquau: "2026-12-20" }))).toEqual({
      etat: "fait",
    });
    expect(rpc).toHaveBeenCalledWith("pause_my_streak", {
      p_church: EGLISE,
      p_until: "2026-12-20",
    });
  });
  it("une date ou une église invalide : refusée avant la base", async () => {
    for (const valeurs of <Record<string, string>[]>[
      { churchId: EGLISE, jusquau: "20/12/2026" },
      { churchId: EGLISE },
      { churchId: "pas-une-eglise", jusquau: "2026-12-20" },
    ]) {
      expect(await mettreEnPause(PRET, form(valeurs))).toEqual({
        etat: "erreur",
        erreur: "formulaire",
      });
    }
    expect(rpc).not.toHaveBeenCalled();
  });
  it("la base refuse : une pause déjà en cours, une durée trop longue, un module inactif", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "23505", message: "déjà" } });
    expect(await mettreEnPause(PRET, form({ churchId: EGLISE, jusquau: "2026-12-20" }))).toEqual({
      etat: "erreur",
      erreur: "deja",
    });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "23514", message: "limite" } });
    expect(await mettreEnPause(PRET, form({ churchId: EGLISE, jusquau: "2027-06-20" }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "42501", message: "refus" } });
    expect(await mettreEnPause(PRET, form({ churchId: EGLISE, jusquau: "2026-12-20" }))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
    expect(journaliserErreur).toHaveBeenCalledTimes(3);
  });
  it("sans base joignable : erreur technique", async () => {
    getServerSupabase.mockResolvedValue(null);
    expect(await mettreEnPause(PRET, form({ churchId: EGLISE, jusquau: "2026-12-20" }))).toEqual({
      etat: "erreur",
      erreur: "technique",
    });
  });
});

describe("reprendre la série", () => {
  it("la base arrête la pause en cours", async () => {
    expect(await reprendre(PRET, form({ churchId: EGLISE }))).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("resume_my_streak", { p_church: EGLISE });
  });
  it("une église invalide : refusée avant la base", async () => {
    expect(await reprendre(PRET, form({ churchId: "x" }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("la base refuse : refus", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "42501", message: "refus" } });
    expect(await reprendre(PRET, form({ churchId: EGLISE }))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
  });
});
