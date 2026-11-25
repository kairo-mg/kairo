import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentCommunity: vi.fn(),
  getSessionUser: vi.fn(),
  cookies: vi.fn(),
  createAdminClient: vi.fn(),
  lireEntree: vi.fn(),
}));
vi.mock("../lib/community", () => ({ getCurrentCommunity: mocks.getCurrentCommunity }));
vi.mock("../lib/auth", () => ({ getSessionUser: mocks.getSessionUser }));
vi.mock("next/headers", () => ({ cookies: mocks.cookies }));
vi.mock("../lib/supabase/admin", () => ({ createAdminClient: mocks.createAdminClient }));
vi.mock("../lib/qr", () => ({ lireEntree: mocks.lireEntree, COOKIE_ENTREE: "kairo-entree" }));
import { getAttendanceScan } from "../lib/attendance-scan";
import { confirmAttendance } from "../app/(fidele)/presence/actions";

const serviceId = "ed000000-0000-4000-8000-000000000003";
const rpc = vi.fn();
const entry = () => ({
  community: "community",
  slug: "saint-hyacinthe",
  service: serviceId,
  scannedAt: Date.now() - 1000,
});
beforeEach(() => {
  vi.clearAllMocks();
  mocks.getCurrentCommunity.mockResolvedValue({ id: "community", cell: "ca-central" });
  mocks.getSessionUser.mockResolvedValue({ userId: "session-user" });
  mocks.cookies.mockResolvedValue({ get: () => ({ value: "signed-cookie" }) });
  mocks.lireEntree.mockResolvedValue(entry());
  mocks.createAdminClient.mockReturnValue({ rpc });
  rpc.mockResolvedValue({
    data: [
      { church_name: "Église (fictif)", service_title: "Culte (fictif)", already_recorded: false },
    ],
    error: null,
  });
});

describe("preuve du scan et confirmation", () => {
  it("l'identité et le culte viennent du serveur", async () => {
    expect(await getAttendanceScan()).not.toBeNull();
    expect(rpc).toHaveBeenCalledWith("scanned_service", {
      p_community: "community",
      p_slug: "saint-hyacinthe",
      p_service: serviceId,
      p_user: "session-user",
    });
  });
  it.each(["community", "session", "cookie", "service", "expired", "future"])(
    "refuse sans preuve complète : %s",
    async (reason) => {
      if (reason === "community") mocks.getCurrentCommunity.mockResolvedValue(null);
      if (reason === "session") mocks.getSessionUser.mockResolvedValue(null);
      if (reason === "cookie") mocks.lireEntree.mockResolvedValue(null);
      if (reason === "service")
        mocks.lireEntree.mockResolvedValue({ ...entry(), service: "invalid" });
      if (reason === "expired")
        mocks.lireEntree.mockResolvedValue({ ...entry(), scannedAt: Date.now() - 1200000 });
      if (reason === "future")
        mocks.lireEntree.mockResolvedValue({ ...entry(), scannedAt: Date.now() + 60000 });
      expect(await getAttendanceScan()).toBeNull();
      expect(mocks.createAdminClient).not.toHaveBeenCalled();
    },
  );
  it("une réponse vide ou une erreur SQL ne dévoile aucun culte", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    expect(await getAttendanceScan()).toBeNull();
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await getAttendanceScan()).toBeNull();
  });
  it("un formulaire sans confirmation ne fait aucune lecture", async () => {
    expect(await confirmAttendance("ready", new FormData())).toBe("unavailable");
    expect(rpc).not.toHaveBeenCalled();
  });
  const form = () => {
    const value = new FormData();
    value.set("confirm", "yes");
    value.set("personId", "forged");
    return value;
  };
  it("enregistre après confirmation, sans accepter une autre identité", async () => {
    rpc
      .mockResolvedValueOnce({ data: [{ already_recorded: false }], error: null })
      .mockResolvedValueOnce({ data: "attendance-id", error: null });
    expect(await confirmAttendance("ready", form())).toBe("recorded");
    expect(rpc).toHaveBeenLastCalledWith(
      "confirm_scanned_family",
      expect.objectContaining({ p_user: "session-user", p_service: serviceId }),
    );
  });
  it("un second scan affiche un message sans nouvel écrit", async () => {
    rpc.mockResolvedValue({ data: [{ already_recorded: true }], error: null });
    expect(await confirmAttendance("ready", form())).toBe("alreadyRecorded");
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it("preuve expirée entre l'affichage et la confirmation : aucun pointage", async () => {
    mocks.lireEntree.mockResolvedValue(null);
    expect(await confirmAttendance("ready", form())).toBe("expired");
    expect(rpc).not.toHaveBeenCalled();
  });
  it("traite l'expiration SQL et les erreurs", async () => {
    rpc
      .mockResolvedValueOnce({ data: [{ already_recorded: false }], error: null })
      .mockResolvedValueOnce({ data: null, error: null });
    expect(await confirmAttendance("ready", form())).toBe("expired");
    rpc
      .mockResolvedValueOnce({ data: [{ already_recorded: false }], error: null })
      .mockResolvedValueOnce({ data: null, error: { code: "42501" } });
    expect(await confirmAttendance("ready", form())).toBe("unavailable");
  });
  it("une exception ne quitte pas l'action", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    rpc.mockRejectedValue(new Error("panne fictive"));
    expect(await confirmAttendance("ready", form())).toBe("unavailable");
  });
});

it("un parent déjà présent peut encore pointer un enfant autorisé", async () => {
  rpc
    .mockResolvedValueOnce({ data: [{ already_recorded: true }], error: null })
    .mockResolvedValueOnce({ data: "record-id", error: null });
  const f = new FormData();
  f.set("confirm", "yes");
  f.append("children", "ad000002-0000-4000-8000-000000000001");
  expect(await confirmAttendance("ready", f)).toBe("recorded");
  expect(rpc).toHaveBeenLastCalledWith(
    "confirm_scanned_family",
    expect.objectContaining({ p_children: ["ad000002-0000-4000-8000-000000000001"] }),
  );
});
