import { beforeEach, describe, expect, it, vi } from "vitest";
const { getServerSupabase, getActiveChurch } = vi.hoisted(() => ({
  getServerSupabase: vi.fn(),
  getActiveChurch: vi.fn(),
}));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/auth", () => ({ getActiveChurch }));
import {
  saveService,
  saveServiceType,
  archiveService,
  archiveServiceType,
} from "../app/admin/(espace)/cultes/actions";
const rpc = vi.fn();
const id = "00000000-0000-4000-8000-000000000001";
const ready = { etat: "pret" } as const;
function form(values: Record<string, string>) {
  const result = new FormData();
  for (const [key, value] of Object.entries(values)) result.set(key, value);
  return result;
}
beforeEach(() => {
  vi.clearAllMocks();
  getServerSupabase.mockResolvedValue({ rpc });
  getActiveChurch.mockResolvedValue({ id });
  rpc.mockResolvedValue({ data: id, error: null });
});
describe("actions des cultes", () => {
  it("valide avant toute requête", async () => {
    for (const action of [saveService, saveServiceType, archiveService, archiveServiceType])
      expect(await action(ready, form({}))).toEqual({ etat: "erreur", erreur: "formulaire" });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("enregistre le type dans l'église active et traduit un refus", async () => {
    expect(await saveServiceType(ready, form({ name: " Culte fictif " }))).toEqual({
      etat: "fait",
    });
    expect(rpc).toHaveBeenCalledWith("save_service_type", {
      p_church: id,
      p_name: "Culte fictif",
      p_id: undefined,
    });
    rpc.mockResolvedValue({ error: { code: "42501" } });
    expect(await saveServiceType(ready, form({ name: "Fictif" }))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
  });
  it("normalise datetime-local et laisse le calcul du fuseau à la base", async () => {
    expect(
      await saveService(
        ready,
        form({
          typeId: id,
          title: "Culte fictif",
          localStart: "2026-12-20T10:00",
          duration: "90",
          audience: "church",
          audienceId: "",
          location: "Salle",
          recurrence: "weekly",
        }),
      ),
    ).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith(
      "save_service",
      expect.objectContaining({
        p_local_start: "2026-12-20T10:00:00",
        p_recurrence: "weekly",
        p_church: id,
        p_duration: 90,
        p_audience_id: null,
      }),
    );
  });
  it("archive une occurrence ou sa série, et refuse les types liés", async () => {
    await archiveService(ready, form({ id, series: "on" }));
    expect(rpc).toHaveBeenCalledWith("archive_service", { p_id: id, p_series: true });
    rpc.mockResolvedValue({ error: { code: "23503" } });
    expect(await archiveServiceType(ready, form({ id }))).toEqual({
      etat: "erreur",
      erreur: "lie",
    });
  });
  it("échoue sans session ni base", async () => {
    getServerSupabase.mockResolvedValue(null);
    for (const action of [archiveService, archiveServiceType])
      expect(await action(ready, form({ id }))).toEqual({ etat: "erreur", erreur: "technique" });
    expect(await saveServiceType(ready, form({ name: "Fictif" }))).toEqual({
      etat: "erreur",
      erreur: "technique",
    });
  });
});
