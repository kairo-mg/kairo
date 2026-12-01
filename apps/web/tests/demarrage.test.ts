import { beforeEach, describe, expect, it, vi } from "vitest";

// V07-11 · La lecture du démarrage : un seul appel à church_onboarding pour l'église active, la forme relue par Zod ;
// un refus de la base ou une forme inattendue donnent null (écran sans liste), jamais une exception.
const mocks = vi.hoisted(() => ({ getServerSupabase: vi.fn(), rpc: vi.fn() }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase: mocks.getServerSupabase }));
import { demarrageDeLEglise } from "../lib/admin/demarrage";

const EGLISE = "0c000000-0000-4000-8000-000000000001";
const ETAT = {
  branding: true,
  schedules: 2,
  donation_categories: null,
  tribes: 3,
  departments: 5,
  invitations: { total: 6, activated: 4 },
  qr_checkins: 0,
  training: { opened: false, team: 0 },
  attendances: 0,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
  mocks.getServerSupabase.mockResolvedValue({ rpc: mocks.rpc });
  mocks.rpc.mockResolvedValue({ data: ETAT, error: null });
});

describe("demarrageDeLEglise", () => {
  it("lit l'état de l'église active en un appel", async () => {
    expect(await demarrageDeLEglise(EGLISE)).toEqual(ETAT);
    expect(mocks.rpc).toHaveBeenCalledWith("church_onboarding", { p_church: EGLISE });
  });

  it("un refus de la base donne null", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "Accès refusé" } });
    expect(await demarrageDeLEglise(EGLISE)).toBeNull();
  });

  it("une forme inattendue donne null", async () => {
    mocks.rpc.mockResolvedValue({ data: { ...ETAT, tribes: "trois" }, error: null });
    expect(await demarrageDeLEglise(EGLISE)).toBeNull();
  });

  it("sans client Supabase : null", async () => {
    mocks.getServerSupabase.mockResolvedValue(null);
    expect(await demarrageDeLEglise(EGLISE)).toBeNull();
  });
});
