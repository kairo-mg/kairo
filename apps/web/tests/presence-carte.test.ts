import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot E1 · « Ma carte » : la base émet le jeton de la carte de l'application de la personne connectée ; le serveur le
// rend en image de QR (aucune donnée personnelle dedans) ; une panne ou un refus donne une erreur, jamais de jeton.
const mocks = vi.hoisted(() => ({
  getServerSupabase: vi.fn(),
  egliseDuFidele: vi.fn(),
}));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase: mocks.getServerSupabase }));
vi.mock("../lib/community", () => ({
  getCurrentCommunity: async () => ({ id: "0a000000-0000-4000-8000-000000000001" }),
}));
vi.mock("../lib/fidele", () => ({ egliseDuFidele: mocks.egliseDuFidele }));
import { obtenirMaCarte } from "../app/(fidele)/presence/carte-actions";

const rpc = vi.fn();
const EGLISE = "0c000000-0000-4000-8000-000000000001";
const JETON = "a".repeat(43);

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
  mocks.getServerSupabase.mockResolvedValue({ rpc });
  mocks.egliseDuFidele.mockResolvedValue(EGLISE);
  rpc.mockResolvedValue({ data: JETON, error: null });
});

describe("obtenirMaCarte", () => {
  it("la carte de SON église, rendue en image de QR (le jeton seul, jamais en clair)", async () => {
    const carte = await obtenirMaCarte();
    expect(rpc).toHaveBeenCalledWith("my_app_member_card", { p_church: EGLISE });
    expect(carte.etat).toBe("ok");
    if (carte.etat !== "ok") return;
    expect(carte.image.startsWith("data:image/svg+xml;base64,")).toBe(true);
    expect(JSON.stringify(carte)).not.toContain(JETON);
  });

  it("sans église (aucune appartenance) : erreur, la base n'est pas appelée", async () => {
    mocks.egliseDuFidele.mockResolvedValue(null);
    expect(await obtenirMaCarte()).toEqual({ etat: "erreur" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("la base refuse (session révoquée) ou tombe : erreur", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "Session inactive" } });
    expect(await obtenirMaCarte()).toEqual({ etat: "erreur" });
    rpc.mockRejectedValue(new Error("réseau"));
    expect(await obtenirMaCarte()).toEqual({ etat: "erreur" });
  });
});
