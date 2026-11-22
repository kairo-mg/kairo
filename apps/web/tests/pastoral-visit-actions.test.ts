import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ access: vi.fn(), db: vi.fn() }));
vi.mock("../lib/admin/acces", () => ({ verifierAccesAdmin: mocks.access }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase: mocks.db }));
import {
  readPastoralVisits,
  createPastoralVisit,
} from "../app/admin/(espace)/fideles/pastoral-visit-actions";
const id = "ae000000-0000-4000-8000-000000000009",
  rpc = vi.fn();
const input = {
  membershipId: id,
  kind: "visit",
  happenedOn: "2026-11-22",
  summary: "Visite fictive",
  followUp: "Rappeler (fictif)",
};
beforeEach(() => {
  vi.resetAllMocks();
  mocks.access.mockResolvedValue({ ok: true });
  mocks.db.mockResolvedValue({ rpc });
});
describe("actions du journal pastoral", () => {
  it("valide avant d’appeler la base", async () => {
    expect(await createPastoralVisit({ ...input, kind: "autre" })).toBe(false);
    expect(await readPastoralVisits("autre")).toEqual({ ok: false });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("refuse une session absente", async () => {
    mocks.access.mockResolvedValue({ ok: false });
    expect(await createPastoralVisit(input)).toBe(false);
    expect(await readPastoralVisits(id)).toEqual({ ok: false });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("transmet une date civile et le compte rendu validé", async () => {
    rpc.mockResolvedValue({ error: null, data: id });
    expect(await createPastoralVisit(input)).toBe(true);
    expect(rpc).toHaveBeenCalledWith("create_pastoral_visit", {
      p_membership: id,
      p_kind: "visit",
      p_happened_on: "2026-11-22",
      p_summary: "Visite fictive",
      p_follow_up: "Rappeler (fictif)",
    });
  });
  it("valide les lignes renvoyées et respecte un refus SQL", async () => {
    rpc.mockResolvedValue({ error: null, data: [] });
    expect(await readPastoralVisits(id)).toEqual({ ok: true, visits: [] });
    rpc.mockResolvedValue({ error: { code: "42501" }, data: null });
    expect(await readPastoralVisits(id)).toEqual({ ok: false });
    expect(await createPastoralVisit(input)).toBe(false);
    rpc.mockResolvedValue({ error: null, data: [{ email: "interdit" }] });
    expect(await readPastoralVisits(id)).toEqual({ ok: false });
  });
  it("ne journalise pas un résumé présent dans une exception", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockRejectedValue(new Error("Résumé confidentiel fictif"));
    expect(await createPastoralVisit(input)).toBe(false);
    expect(await readPastoralVisits(id)).toEqual({ ok: false });
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});
