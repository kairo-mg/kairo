import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot E3 (décision 30) · L'administration se rouvre avec le code seulement : verrouillée après inactivité (cookie
// posé par le serveur), ou dès que le code de l'application d'authentification a plus de 12 heures.
const mocks = vi.hoisted(() => ({
  jar: { get: vi.fn(), set: vi.fn(), delete: vi.fn() },
  getClaims: vi.fn(),
  getServerSupabase: vi.fn(),
}));
vi.mock("next/headers", () => ({ cookies: async () => mocks.jar }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase: mocks.getServerSupabase }));
import {
  administrationVerrouillee,
  COOKIE_VERROU,
  leverVerrou,
  poserVerrou,
} from "../lib/admin/verrou";

const ilYa = (heures: number) => Date.now() / 1000 - heures * 3600;
const claims = (heures: number) => ({
  data: { claims: { amr: [{ method: "totp", timestamp: ilYa(heures) }] } },
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.jar.get.mockReturnValue(undefined);
  mocks.getServerSupabase.mockResolvedValue({ auth: { getClaims: mocks.getClaims } });
  mocks.getClaims.mockResolvedValue(claims(1));
});

describe("administrationVerrouillee", () => {
  it("code vérifié il y a 1 h, pas de verrou : ouverte", async () => {
    expect(await administrationVerrouillee()).toBe(false);
  });
  it("le verrou d'inactivité est posé : verrouillée, même avec un code récent", async () => {
    mocks.jar.get.mockImplementation((nom: string) =>
      nom === COOKIE_VERROU ? { value: "1" } : undefined,
    );
    expect(await administrationVerrouillee()).toBe(true);
  });
  it("code de plus de 12 heures : verrouillée", async () => {
    mocks.getClaims.mockResolvedValue(claims(13));
    expect(await administrationVerrouillee()).toBe(true);
  });
  it("jeton illisible ou panne : verrouillée (on redemande le code plutôt que d'ouvrir)", async () => {
    mocks.getClaims.mockResolvedValue({ data: null });
    expect(await administrationVerrouillee()).toBe(true);
    mocks.getClaims.mockRejectedValue(new Error("panne"));
    expect(await administrationVerrouillee()).toBe(true);
    mocks.getServerSupabase.mockResolvedValue(null);
    expect(await administrationVerrouillee()).toBe(true);
  });
});

describe("poser et lever le verrou", () => {
  it("un cookie httpOnly posé par le serveur, puis effacé", async () => {
    await poserVerrou();
    expect(mocks.jar.set).toHaveBeenCalledWith(
      COOKIE_VERROU,
      "1",
      expect.objectContaining({ httpOnly: true, sameSite: "lax", path: "/" }),
    );
    await leverVerrou();
    expect(mocks.jar.delete).toHaveBeenCalledWith(COOKIE_VERROU);
  });
});
