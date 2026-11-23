import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionClient } from "@kairo/db";
const mocks = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("../lib/email", () => ({
  sendEmail: mocks.send,
  echapperHtml: (value: string) => value.replace(/</g, "&lt;").replace(/>/g, "&gt;"),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string, values?: Record<string, unknown>) =>
    key === "greeting"
      ? `Bonjour ${values?.name}`
      : key === "granted" || key === "revoked"
        ? `${key} ${values?.name}`
        : key,
}));
import { sendSensitiveAccessNotice } from "../lib/sensitive-access/notice";
const rpc = vi.fn();
// Client réduit au seul transport RPC utilisé, sans réseau dans ces tests.
const db = { rpc } as unknown as SessionClient;
const row = {
  email: "adjoint@test.local",
  first_name: "Adjoint (fictif)",
  grantee_name: "Adjoint (fictif)",
  scope: "pastoral_notes",
  revoked: false,
  expires_at: null,
};
beforeEach(() => {
  vi.resetAllMocks();
  mocks.send.mockResolvedValue(undefined);
});
describe("avis des délégations", () => {
  it("déduplique le principal qui serait aussi bénéficiaire", async () => {
    rpc.mockResolvedValue({ data: [row, row], error: null });
    expect(await sendSensitiveAccessNotice(db, "uuid", "Église fictive", "America/Toronto")).toBe(
      true,
    );
    expect(mocks.send).toHaveBeenCalledOnce();
  });
  it("envoie à chaque destinataire sans copier le motif ni une note", async () => {
    rpc.mockResolvedValue({ data: [row, { ...row, email: "pasteur@test.local" }], error: null });
    expect(await sendSensitiveAccessNotice(db, "uuid", "Église fictive", "America/Toronto")).toBe(
      true,
    );
    expect(mocks.send).toHaveBeenCalledTimes(2);
    expect(mocks.send.mock.calls[0]?.[0]).toMatchObject({ to: "adjoint@test.local" });
  });
  it("échappe les valeurs utilisées dans le HTML", async () => {
    rpc.mockResolvedValue({ data: [{ ...row, grantee_name: "<fictif>" }], error: null });
    await sendSensitiveAccessNotice(db, "uuid", "Église fictive", "America/Toronto");
    expect(mocks.send.mock.calls[0]?.[0].html).toContain("&lt;fictif&gt;");
  });
  it("continue l’autre envoi si le premier échoue", async () => {
    rpc.mockResolvedValue({
      data: [
        row,
        { ...row, email: "pasteur@test.local", revoked: true, expires_at: "2026-12-31T12:00:00Z" },
      ],
      error: null,
    });
    mocks.send.mockRejectedValueOnce(new Error("échec fictif"));
    expect(await sendSensitiveAccessNotice(db, "uuid", "Église fictive", "America/Toronto")).toBe(
      false,
    );
    expect(mocks.send).toHaveBeenCalledTimes(2);
  });
  it("ne prétend pas avertir sans destinataire ou sans autorisation", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    expect(await sendSensitiveAccessNotice(db, "uuid", "Église fictive", "America/Toronto")).toBe(
      false,
    );
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await sendSensitiveAccessNotice(db, "uuid", "Église fictive", "America/Toronto")).toBe(
      false,
    );
    expect(mocks.send).not.toHaveBeenCalled();
  });
});
