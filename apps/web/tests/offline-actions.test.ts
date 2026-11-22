import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OfflineEntry } from "@kairo/core";
const mocks = vi.hoisted(() => ({ access: vi.fn(), community: vi.fn(), db: vi.fn() }));
vi.mock("../lib/admin/acces", () => ({ verifierAccesAdmin: mocks.access }));
vi.mock("../lib/community", () => ({ getCurrentCommunity: mocks.community }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase: mocks.db }));
import {
  loadOfflineDirectory,
  syncOfflineEntry,
} from "../app/admin/(espace)/pointage/offline-actions";
const scope = {
  communityId: "0a000000-0000-4000-8000-000000000001",
  userId: "ab000000-0000-4000-8000-000000000006",
  churchId: "0c000000-0000-4000-8000-000000000001",
};
const session = "5e000000-0000-4000-8000-000000000001",
  service = "ed000000-0000-4000-8000-000000000003";
const entry: OfflineEntry = {
  scope,
  serviceId: service,
  personId: "ad000000-0000-4000-8000-000000000009",
  clientId: "ff000000-0000-4000-8000-000000000001",
  queuedAt: "2026-11-21T12:00:00.000Z",
  state: "pending",
};
const rpc = vi.fn(),
  claims = vi.fn();
beforeEach(() => {
  vi.resetAllMocks();
  mocks.access.mockResolvedValue({
    ok: true,
    eglise: { id: scope.churchId },
    utilisateur: { userId: scope.userId, sessionId: session },
  });
  mocks.community.mockResolvedValue({ id: scope.communityId });
  mocks.db.mockResolvedValue({ rpc, auth: { getClaims: claims } });
  claims.mockResolvedValue({
    data: { claims: { exp: Math.floor(Date.now() / 1000) + 3600 } },
    error: null,
  });
});
describe("actions hors ligne", () => {
  it("valide le culte avant de lire la base", async () => {
    expect(await loadOfflineDirectory("invalide")).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });
  it("ne renvoie que la projection minimale et une expiration vérifiée", async () => {
    rpc.mockResolvedValue({
      data: [
        {
          person_id: entry.personId,
          first_name: "Fidèle",
          last_name: "Fictif",
          household_ids: [],
          present: false,
        },
      ],
      error: null,
    });
    expect(await loadOfflineDirectory(service)).toMatchObject({
      scope,
      sessionId: session,
      serviceId: service,
    });
    rpc.mockResolvedValue({ data: [{ birth_date: "2020-01-01" }], error: null });
    expect(await loadOfflineDirectory(service)).toBeNull();
  });
  it("ne prépare rien sans accès ou avec un jeton expiré", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    claims.mockResolvedValue({ data: { claims: { exp: 1 } }, error: null });
    expect(await loadOfflineDirectory(service)).toBeNull();
    mocks.access.mockResolvedValue({ ok: false });
    expect(await loadOfflineDirectory(service)).toBeNull();
  });
  it("refuse un autre compte ou une autre église sans appel SQL", async () => {
    expect(await syncOfflineEntry({ ...entry, scope: { ...scope, userId: entry.personId } })).toBe(
      "refused",
    );
    expect(
      await syncOfflineEntry({ ...entry, scope: { ...scope, churchId: entry.personId } }),
    ).toBe("refused");
    expect(rpc).not.toHaveBeenCalled();
  });
  it("revalide la file et transmet le même UUID", async () => {
    expect(await syncOfflineEntry({ ...entry, clientId: "invalide" })).toBe("refused");
    rpc.mockResolvedValue({ data: entry.clientId, error: null });
    expect(await syncOfflineEntry(entry)).toBe("recorded");
    expect(rpc).toHaveBeenCalledWith("sync_offline_attendance", {
      p_church: scope.churchId,
      p_service: service,
      p_person: entry.personId,
      p_client: entry.clientId,
    });
  });
  it.each([
    ["23514", "Motif de correction requis", "needsReason"],
    ["42501", "Refus fictif", "refused"],
    ["23514", "Culte indisponible", "refused"],
    ["08006", "Panne fictive", "unavailable"],
  ])("conserve le résultat %s %s", async (code, message, result) => {
    rpc.mockResolvedValue({ data: null, error: { code, message } });
    expect(await syncOfflineEntry(entry)).toBe(result);
  });
  it("ne confond pas exception, données absentes et accusé de succès", async () => {
    rpc.mockRejectedValue(new Error("coupure fictive"));
    expect(await syncOfflineEntry(entry)).toBe("unavailable");
    expect(await loadOfflineDirectory(service)).toBeNull();
    rpc.mockResolvedValue({ data: null, error: null });
    expect(await syncOfflineEntry(entry)).toBe("unavailable");
    mocks.access.mockResolvedValue({ ok: false });
    expect(await syncOfflineEntry(entry)).toBe("refused");
  });
});
