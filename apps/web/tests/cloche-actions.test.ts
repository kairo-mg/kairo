import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot G1 · Marquer les notifications de la cloche comme lues : entrée revalidée (règle 4), église de la session
// (jamais du navigateur), la base n'agit que sur la liste de la personne.
const { getServerSupabase, verifierAccesAdmin } = vi.hoisted(() => ({
  getServerSupabase: vi.fn(),
  verifierAccesAdmin: vi.fn(),
}));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/admin/acces", () => ({ verifierAccesAdmin }));

import { marquerNotificationLue, toutMarquerLu } from "../app/admin/(espace)/notifications/actions";

const rpc = vi.fn();
const EGLISE = "0c000000-0000-4000-8000-000000000003";
const ID = "af000022-0000-4000-8000-000000000001";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  getServerSupabase.mockResolvedValue({ rpc });
  verifierAccesAdmin.mockResolvedValue({ ok: true, eglise: { id: EGLISE } });
  rpc.mockResolvedValue({ data: null, error: null });
});

describe("marquerNotificationLue", () => {
  it("un élément : sa sorte et son identifiant, dans l'église de la session", async () => {
    expect(await marquerNotificationLue({ kind: "role", id: ID })).toBe(true);
    expect(rpc).toHaveBeenCalledWith("mark_admin_notification_read", {
      p_church: EGLISE,
      p_kind: "role",
      p_id: ID,
    });
  });
  it("une sorte inconnue : refusée sans appeler la base", async () => {
    expect(await marquerNotificationLue({ kind: "note", id: ID })).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("hors de sa liste (42501) ou sans accès : false", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "42501", message: "x" } });
    expect(await marquerNotificationLue({ kind: "role", id: ID })).toBe(false);
    verifierAccesAdmin.mockResolvedValue({ ok: false, raison: "aal1" });
    expect(await marquerNotificationLue({ kind: "role", id: ID })).toBe(false);
  });
});

describe("toutMarquerLu", () => {
  it("toute sa liste, dans l'église de la session", async () => {
    expect(await toutMarquerLu()).toBe(true);
    expect(rpc).toHaveBeenCalledWith("mark_all_admin_notifications_read", { p_church: EGLISE });
  });
  it("sans accès : la base n'est pas appelée", async () => {
    verifierAccesAdmin.mockResolvedValue({ ok: false, raison: "aal1" });
    expect(await toutMarquerLu()).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
});
