import { beforeEach, describe, expect, it, vi } from "vitest";

// Visite guidée · terminerVisite : un espace connu seulement, la session de la personne (jamais la clé secrète), et la
// marque posée dans SES user_metadata, sans toucher au reste.
const mocks = vi.hoisted(() => ({ getServerSupabase: vi.fn() }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase: mocks.getServerSupabase }));
import { terminerVisite } from "../app/visite-actions";

const auth = { getClaims: vi.fn(), updateUser: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
  mocks.getServerSupabase.mockResolvedValue({ auth });
  auth.getClaims.mockResolvedValue({
    data: { claims: { sub: "ab0000ff-0000-4000-8000-000000000001" } },
  });
  auth.updateUser.mockResolvedValue({ data: {}, error: null });
});

describe("terminerVisite", () => {
  it("se souvient de la visite de l'espace pour le compte connecté", async () => {
    expect(await terminerVisite("fidele")).toBe("fait");
    expect(auth.updateUser).toHaveBeenCalledWith({ data: { visite_fidele: 1 } });
    expect(await terminerVisite("admin")).toBe("fait");
    expect(auth.updateUser).toHaveBeenLastCalledWith({ data: { visite_admin: 1 } });
  });

  it("refuse un espace inconnu, sans rien écrire", async () => {
    for (const entree of ["console", "", null, { espace: "fidele" }]) {
      expect(await terminerVisite(entree)).toBe("refuse");
    }
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("refuse sans personne connectée", async () => {
    auth.getClaims.mockResolvedValue({ data: null });
    expect(await terminerVisite("fidele")).toBe("refuse");
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("une erreur de Supabase Auth devient « technique », jamais une exception", async () => {
    auth.updateUser.mockResolvedValue({
      data: null,
      error: { code: "unexpected_failure", status: 500 },
    });
    expect(await terminerVisite("admin")).toBe("technique");
    auth.updateUser.mockRejectedValue(new Error("réseau"));
    expect(await terminerVisite("admin")).toBe("technique");
    mocks.getServerSupabase.mockResolvedValue(null);
    expect(await terminerVisite("admin")).toBe("technique");
  });
});
