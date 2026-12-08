import { beforeEach, describe, expect, it, vi } from "vitest";

// V02-16 · Déconnecter un appareil (revoke_my_session, identifiant validé avant la base) ou tous les autres (Supabase
// Auth, portée « others » : jamais celui-ci).
const { getServerSupabase } = vi.hoisted(() => ({ getServerSupabase: vi.fn() }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));

import { deconnecterAppareil, deconnecterLesAutres } from "../app/admin/(espace)/appareils/actions";

const SESSION = "5e000000-0000-4000-8000-000000000002";
const rpc = vi.fn();
const signOut = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  getServerSupabase.mockResolvedValue({ rpc, auth: { signOut } });
  rpc.mockResolvedValue({ data: null, error: null });
  signOut.mockResolvedValue({ error: null });
});

function formulaire(sessionId: string) {
  const f = new FormData();
  f.set("sessionId", sessionId);
  return f;
}

describe("deconnecterAppareil", () => {
  it("appelle revoke_my_session avec l'identifiant de l'appareil", async () => {
    expect(await deconnecterAppareil({ etat: "pret" }, formulaire(SESSION))).toEqual({
      etat: "fait",
    });
    expect(rpc).toHaveBeenCalledWith("revoke_my_session", { p_session: SESSION });
  });

  it("un identifiant invalide n'arrive pas à la base", async () => {
    expect(await deconnecterAppareil({ etat: "pret" }, formulaire("tout"))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("la base refuse (autre compte, aal1…) : erreur technique, journalisée", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "P0002", message: "Appareil inconnu" } });
    expect(await deconnecterAppareil({ etat: "pret" }, formulaire(SESSION))).toEqual({
      etat: "erreur",
      erreur: "technique",
    });
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).toContain(
      "appareils.deconnexion_refusee",
    );
  });
});

describe("deconnecterLesAutres", () => {
  it("Supabase Auth, portée « others » : cet appareil reste connecté", async () => {
    expect(await deconnecterLesAutres()).toEqual({ etat: "fait" });
    expect(signOut).toHaveBeenCalledWith({ scope: "others" });
  });

  it("une erreur de Supabase Auth : erreur technique", async () => {
    signOut.mockResolvedValue({ error: { code: "x", status: 500 } });
    expect(await deconnecterLesAutres()).toEqual({ etat: "erreur", erreur: "technique" });
  });
});
