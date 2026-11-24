import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  person: vi.fn(),
  db: vi.fn(),
  access: vi.fn(),
  authority: vi.fn(),
}));
vi.mock("../lib/auth", () => ({
  getCurrentPerson: mocks.person,
  getActiveChurchAuthority: mocks.authority,
}));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase: mocks.db }));
vi.mock("../lib/admin/acces", () => ({ verifierAccesAdmin: mocks.access }));
import { createAbsenceNotice, cancelAbsenceNotice } from "../app/absences/actions";
import { markAbsenceNotificationRead } from "../app/admin/(espace)/alertes/actions";
const id = "ae000000-0000-4000-8000-000000000009",
  rpc = vi.fn();
const input = { membershipId: id, startsOn: "2026-11-22", endsOn: "2026-11-29", kind: "travel" };
beforeEach(() => {
  vi.resetAllMocks();
  mocks.person.mockResolvedValue({ id });
  mocks.db.mockResolvedValue({ rpc });
  mocks.access.mockResolvedValue({ ok: true });
  mocks.authority.mockResolvedValue({ roles: ["tribe_leader"] });
  rpc.mockResolvedValue({ data: id, error: null });
});
describe("déclarations et notifications d’absence", () => {
  it("valide chaque entrée avant les accès", async () => {
    expect(await createAbsenceNotice({ ...input, endsOn: "2026-11-21" })).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(await cancelAbsenceNotice("autre")).toEqual({ ok: false, error: "invalid" });
    expect(await markAbsenceNotificationRead("autre")).toEqual({ ok: false, error: "invalid" });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("refuse une session absente", async () => {
    mocks.person.mockResolvedValue(null);
    mocks.access.mockResolvedValue({ ok: false });
    expect(await createAbsenceNotice(input)).toEqual({ ok: false, error: "refused" });
    expect(await cancelAbsenceNotice(id)).toEqual({ ok: false, error: "refused" });
    expect(await markAbsenceNotificationRead(id)).toEqual({ ok: false, error: "refused" });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("ne transmet aucune identité de personne choisie par le client", async () => {
    expect(await createAbsenceNotice(input)).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("create_absence_notice", {
      p_membership: id,
      p_starts_on: "2026-11-22",
      p_ends_on: "2026-11-29",
      p_kind: "travel",
    });
  });
  it("annule même si l’annulation a déjà été faite", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    expect(await cancelAbsenceNotice(id)).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("cancel_absence_notice", { p_notice: id });
  });
  it("permet la lecture au responsable mais refuse le super administrateur", async () => {
    expect(await markAbsenceNotificationRead(id)).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("mark_absence_notification_read", { p_notification: id });
    rpc.mockClear();
    mocks.authority.mockResolvedValue({ roles: ["super_admin"] });
    expect(await markAbsenceNotificationRead(id)).toEqual({ ok: false, error: "refused" });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("restitue les refus SQL sans révéler les erreurs", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: "42501", message: "donnée fictive privée" },
    });
    expect(await createAbsenceNotice(input)).toEqual({ ok: false, error: "refused" });
    expect(await cancelAbsenceNotice(id)).toEqual({ ok: false, error: "refused" });
    expect(await markAbsenceNotificationRead(id)).toEqual({ ok: false, error: "refused" });
    rpc.mockResolvedValue({ data: null, error: { code: "23514" } });
    expect(await createAbsenceNotice(input)).toEqual({ ok: false, error: "invalid" });
  });
  it("traite les pannes sans exception ni journal contenant des données", async () => {
    rpc.mockRejectedValue(new Error("absence fictive privée"));
    expect(await createAbsenceNotice(input)).toEqual({ ok: false, error: "technical" });
    expect(await cancelAbsenceNotice(id)).toEqual({ ok: false, error: "technical" });
    expect(await markAbsenceNotificationRead(id)).toEqual({ ok: false, error: "technical" });
  });
});
