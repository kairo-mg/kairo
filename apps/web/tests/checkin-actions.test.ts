import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  getActiveChurchAuthority: vi.fn(),
  getServerSupabase: vi.fn(),
  cookie: vi.fn(),
}));
// Lot P6 · Le cookie de l'église active (sélecteur) : absent par défaut ; les tests du pointage en un appel le posent
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (nom: string) => mocks.cookie(nom) }),
}));
vi.mock("../lib/auth", () => ({ getActiveChurchAuthority: mocks.getActiveChurchAuthority }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase: mocks.getServerSupabase }));
import { recordCard, recordFamily } from "../app/admin/(espace)/pointage/actions";
import { loadAttendanceSummary } from "../app/admin/(espace)/pointage/summary-actions";
import { correctAttendance } from "../app/admin/(espace)/pointage/correction-actions";
import { usesWelcomeDirectory } from "../lib/admin/visibility";
const rpc = vi.fn();
const church = "active-church";
const service = "ed000000-0000-4000-8000-000000000003";
const membership = "ae000000-0000-4000-8000-000000000009";
const person = "ad000000-0000-4000-8000-000000000009";
function form(values: Record<string, string | string[]>) {
  const f = new FormData();
  for (const [key, value] of Object.entries(values))
    for (const item of Array.isArray(value) ? value : [value]) f.append(key, item);
  return f;
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.getActiveChurchAuthority.mockResolvedValue({ eglise: { id: "active-church" } });
  mocks.getServerSupabase.mockResolvedValue({ rpc });
  mocks.cookie.mockReturnValue(undefined);
  rpc.mockResolvedValue({ data: "record-id", error: null });
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
describe("pointage accueil", () => {
  it("une carte malformée n'atteint pas la base", async () => {
    expect(
      await recordCard({ state: "ready" }, form({ serviceId: service, token: "faux" })),
    ).toEqual({ state: "error" });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("la carte utilise l'église active et une RPC dédiée", async () => {
    expect(
      await recordCard(
        { state: "ready" },
        form({ serviceId: service, token: "a".repeat(43), church: "forged" }),
      ),
    ).toEqual({ state: "recorded" });
    expect(rpc).toHaveBeenCalledWith("record_member_card_attendance", {
      p_church: "active-church",
      p_service: service,
      p_token: "a".repeat(43),
    });
  });
  it("le foyer transmet toutes les cases cochées", async () => {
    expect(
      await recordFamily(
        { state: "ready" },
        form({ serviceId: service, membershipId: membership, people: [person] }),
      ),
    ).toEqual({ state: "recorded" });
    expect(rpc).toHaveBeenCalledWith("record_checkin_family", {
      p_church: "active-church",
      p_service: service,
      p_membership: membership,
      p_people: [person],
    });
  });
  it("aucune sélection n'est pas un pointage", async () => {
    expect(
      await recordFamily(
        { state: "ready" },
        form({ serviceId: service, membershipId: membership }),
      ),
    ).toEqual({ state: "error" });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("sans session : les deux méthodes refusent", async () => {
    mocks.getActiveChurchAuthority.mockResolvedValue(null);
    expect(
      await recordCard({ state: "ready" }, form({ serviceId: service, token: "a".repeat(43) })),
    ).toEqual({ state: "error" });
    expect(
      await recordFamily(
        { state: "ready" },
        form({ serviceId: service, membershipId: membership, people: [person] }),
      ),
    ).toEqual({ state: "error" });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("une base inaccessible ne donne aucun succès", async () => {
    mocks.getServerSupabase.mockResolvedValue(null);
    expect(
      await recordCard({ state: "ready" }, form({ serviceId: service, token: "a".repeat(43) })),
    ).toEqual({ state: "error" });
  });
  it("traduit les refus SQL des deux méthodes", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(
      await recordCard({ state: "ready" }, form({ serviceId: service, token: "a".repeat(43) })),
    ).toEqual({ state: "error" });
    expect(
      await recordFamily(
        { state: "ready" },
        form({ serviceId: service, membershipId: membership, people: [person] }),
      ),
    ).toEqual({ state: "error" });
  });
  it("une exception ne quitte pas les actions", async () => {
    rpc.mockRejectedValue(new Error("panne fictive"));
    expect(
      await recordCard({ state: "ready" }, form({ serviceId: service, token: "a".repeat(43) })),
    ).toEqual({ state: "error" });
    expect(
      await recordFamily(
        { state: "ready" },
        form({ serviceId: service, membershipId: membership, people: [person] }),
      ),
    ).toEqual({ state: "error" });
  });
});
describe("pointage par carte en un appel (lot P6)", () => {
  const cookieEglise = "0c000000-0000-4000-8000-000000000003";
  const carte = () => form({ serviceId: service, token: "a".repeat(43) });
  beforeEach(() => {
    mocks.cookie.mockImplementation((nom: string) =>
      nom === "kairo-eglise-active" ? { value: cookieEglise } : undefined,
    );
  });
  it("avec le cookie de l'église active : un seul appel, sans relire l'église active", async () => {
    expect(await recordCard({ state: "ready" }, carte())).toEqual({ state: "recorded" });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("record_member_card_attendance", {
      p_church: cookieEglise,
      p_service: service,
      p_token: "a".repeat(43),
    });
    expect(mocks.getActiveChurchAuthority).not.toHaveBeenCalled();
  });
  it("cookie périmé (la base refuse le droit) : on retombe sur l'église active calculée", async () => {
    rpc
      .mockResolvedValueOnce({ data: null, error: { code: "42501" } })
      .mockResolvedValueOnce({ data: "record-id", error: null });
    expect(await recordCard({ state: "ready" }, carte())).toEqual({ state: "recorded" });
    expect(rpc).toHaveBeenLastCalledWith("record_member_card_attendance", {
      p_church: "active-church",
      p_service: service,
      p_token: "a".repeat(43),
    });
  });
  it("refus du droit pour l'église active elle-même : refusé, sans redemander", async () => {
    mocks.getActiveChurchAuthority.mockResolvedValue({ eglise: { id: cookieEglise } });
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await recordCard({ state: "ready" }, carte())).toEqual({ state: "error" });
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it("carte ou culte refusés (23514) : refusé, sans autre appel", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "23514" } });
    expect(await recordCard({ state: "ready" }, carte())).toEqual({ state: "error" });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(mocks.getActiveChurchAuthority).not.toHaveBeenCalled();
  });
  it("un cookie qui n'est pas un identifiant n'atteint jamais la base", async () => {
    mocks.cookie.mockReturnValue({ value: "forged" });
    expect(await recordCard({ state: "ready" }, carte())).toEqual({ state: "recorded" });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith(
      "record_member_card_attendance",
      expect.objectContaining({ p_church: "active-church" }),
    );
  });
  it("cookie refusé et plus aucune église active : refusé", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    mocks.getActiveChurchAuthority.mockResolvedValue(null);
    expect(await recordCard({ state: "ready" }, carte())).toEqual({ state: "error" });
  });
});

it("affiche la projection minimale pour l'accueil, pas pour le pasteur", () => {
  expect(usesWelcomeDirectory({ roles: ["welcome"], isSuperAdmin: false })).toBe(true);
  expect(usesWelcomeDirectory({ roles: ["welcome", "pastor"], isSuperAdmin: false })).toBe(false);
  expect(usesWelcomeDirectory({ roles: ["welcome"], isSuperAdmin: true })).toBe(false);
});

describe("suivi en direct et corrections", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getActiveChurchAuthority.mockResolvedValue({ eglise: { id: church } });
    mocks.getServerSupabase.mockResolvedValue({ rpc });
  });
  it("refuse un identifiant de lecture invalide sans appeler la base", async () => {
    expect(await loadAttendanceSummary("invalide")).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });
  it("valide la projection minimale rendue par la base", async () => {
    const data = { total: 1, members: 1, visitors: 0, children: 0, people: [] };
    rpc.mockResolvedValue({ data, error: null });
    expect(await loadAttendanceSummary(service)).toEqual(data);
    expect(rpc).toHaveBeenCalledWith("attendance_summary", {
      p_church: church,
      p_service: service,
    });
    rpc.mockResolvedValue({ data: { total: 3 }, error: null });
    expect(await loadAttendanceSummary(service)).toBeNull();
  });
  it("refuse une lecture sans session et un refus SQL", async () => {
    mocks.getActiveChurchAuthority.mockResolvedValue(null);
    expect(await loadAttendanceSummary(service)).toBeNull();
    mocks.getActiveChurchAuthority.mockResolvedValue({ eglise: { id: church } });
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await loadAttendanceSummary(service)).toBeNull();
    rpc.mockRejectedValue(new Error("panne fictive"));
    expect(await loadAttendanceSummary(service)).toBeNull();
  });
  it("valide le motif avant tout appel et transmet le contexte de session", async () => {
    const data = { serviceId: service, personId: person, present: "no", reason: "Erreur (fictif)" };
    expect(await correctAttendance({ state: "ready" }, form({ ...data, reason: " " }))).toEqual({
      state: "error",
    });
    expect(rpc).not.toHaveBeenCalled();
    rpc.mockResolvedValue({ data: person, error: null });
    expect(await correctAttendance({ state: "ready" }, form(data))).toEqual({ state: "recorded" });
    expect(rpc).toHaveBeenCalledWith("correct_attendance", {
      p_church: church,
      p_service: service,
      p_person: person,
      p_present: false,
      p_reason: "Erreur (fictif)",
    });
  });
  it("ne donne aucun succès sans session, en cas de refus SQL ou d’exception", async () => {
    const data = form({
      serviceId: service,
      personId: person,
      present: "yes",
      reason: "Erreur (fictif)",
    });
    mocks.getActiveChurchAuthority.mockResolvedValue(null);
    expect(await correctAttendance({ state: "ready" }, data)).toEqual({ state: "error" });
    mocks.getActiveChurchAuthority.mockResolvedValue({ eglise: { id: church } });
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await correctAttendance({ state: "ready" }, data)).toEqual({ state: "error" });
    rpc.mockRejectedValue(new Error("panne fictive"));
    expect(await correctAttendance({ state: "ready" }, data)).toEqual({ state: "error" });
  });
});
