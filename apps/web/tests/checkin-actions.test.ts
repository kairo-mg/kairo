import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ getActiveChurchAuthority: vi.fn(), getServerSupabase: vi.fn() }));
vi.mock("../lib/auth", () => ({ getActiveChurchAuthority: mocks.getActiveChurchAuthority }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase: mocks.getServerSupabase }));
import { recordCard, recordFamily } from "../app/admin/(espace)/pointage/actions";
import { usesWelcomeDirectory } from "../lib/admin/visibility";
const rpc = vi.fn();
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
it("affiche la projection minimale pour l'accueil, pas pour le pasteur", () => {
  expect(usesWelcomeDirectory({ roles: ["welcome"], isSuperAdmin: false })).toBe(true);
  expect(usesWelcomeDirectory({ roles: ["welcome", "pastor"], isSuperAdmin: false })).toBe(false);
  expect(usesWelcomeDirectory({ roles: ["welcome"], isSuperAdmin: true })).toBe(false);
});
