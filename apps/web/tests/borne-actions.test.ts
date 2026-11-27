import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot D4 · La borne d'accueil : un toucher pointe une présence. Zod d'abord (règle 4), puis la base décide
// (sync_offline_attendance : rôle, module, session, fenêtre du culte). Retirer une présence n'existe pas ici.
const mocks = vi.hoisted(() => ({
  getActiveChurchAuthority: vi.fn(),
  getServerSupabase: vi.fn(),
}));
vi.mock("../lib/auth", () => ({ getActiveChurchAuthority: mocks.getActiveChurchAuthority }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase: mocks.getServerSupabase }));
import { pointerALaBorne } from "../app/admin/(espace)/pointage/borne/actions";

const rpc = vi.fn();
const EGLISE = "0c000000-0000-4000-8000-000000000001";
const CULTE = "ed000000-0000-4000-8000-000000000003";
const PERSONNE = "ad000000-0000-4000-8000-000000000009";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getActiveChurchAuthority.mockResolvedValue({ eglise: { id: EGLISE } });
  mocks.getServerSupabase.mockResolvedValue({ rpc });
  rpc.mockResolvedValue({ data: "attendance-id", error: null });
});

describe("pointerALaBorne", () => {
  it("pointe la personne dans l'église ACTIVE, avec un identifiant d'envoi neuf", async () => {
    expect(await pointerALaBorne({ serviceId: CULTE, personId: PERSONNE })).toBe("recorded");
    expect(rpc).toHaveBeenCalledWith("sync_offline_attendance", {
      p_church: EGLISE,
      p_service: CULTE,
      p_person: PERSONNE,
      p_client: expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
    await pointerALaBorne({ serviceId: CULTE, personId: PERSONNE });
    expect(rpc.mock.calls[0]![1].p_client).not.toBe(rpc.mock.calls[1]![1].p_client);
  });

  it("une entrée invalide n'atteint pas la base", async () => {
    for (const entree of [
      { serviceId: "x", personId: PERSONNE },
      { serviceId: CULTE },
      null,
      "texte",
    ]) {
      expect(await pointerALaBorne(entree)).toBe("refused");
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sans session ou sans église active : refusé, rien n'est écrit", async () => {
    mocks.getActiveChurchAuthority.mockResolvedValue(null);
    expect(await pointerALaBorne({ serviceId: CULTE, personId: PERSONNE })).toBe("refused");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("la base refuse (rôle, module) : refusé ; culte fermé : il faut passer par une correction", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "Accès refusé" } });
    expect(await pointerALaBorne({ serviceId: CULTE, personId: PERSONNE })).toBe("refused");
    rpc.mockResolvedValue({
      data: null,
      error: { code: "23514", message: "Motif de correction requis" },
    });
    expect(await pointerALaBorne({ serviceId: CULTE, personId: PERSONNE })).toBe("needsReason");
  });

  it("une panne : indisponible (la borne propose de réessayer)", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "08006", message: "connexion" } });
    expect(await pointerALaBorne({ serviceId: CULTE, personId: PERSONNE })).toBe("unavailable");
    rpc.mockRejectedValue(new Error("réseau"));
    expect(await pointerALaBorne({ serviceId: CULTE, personId: PERSONNE })).toBe("unavailable");
  });
});
