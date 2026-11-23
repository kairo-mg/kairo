import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  access: vi.fn(),
  authority: vi.fn(),
  db: vi.fn(),
  notice: vi.fn(),
}));
vi.mock("../lib/admin/acces", () => ({ verifierAccesAdmin: mocks.access }));
vi.mock("../lib/auth", () => ({ getActiveChurchAuthority: mocks.authority }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase: mocks.db }));
vi.mock("../lib/sensitive-access/notice", () => ({ sendSensitiveAccessNotice: mocks.notice }));
import {
  grantSensitiveAccess,
  revokeSensitiveAccess,
  resendSensitiveAccessNotice,
} from "../app/admin/(espace)/acces-particuliers/actions";
const id = "ae000000-0000-4000-8000-000000000003",
  church = "0c000000-0000-4000-8000-000000000001",
  rpc = vi.fn();
const input = { membershipId: id, scope: "pastoral_notes", reason: "Accord fictif" };
beforeEach(() => {
  vi.resetAllMocks();
  mocks.access.mockResolvedValue({
    ok: true,
    eglise: { id: church, name: "Église fictive", timezone: "America/Toronto" },
  });
  mocks.authority.mockResolvedValue({ isPrincipalPastor: true });
  mocks.db.mockResolvedValue({ rpc });
  mocks.notice.mockResolvedValue(true);
});
describe("actions des accès particuliers", () => {
  it("valide avant toute écriture", async () => {
    expect(await grantSensitiveAccess({ ...input, reason: " " })).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(await grantSensitiveAccess({ ...input, expiresAt: "2020-01-01T00:00:00Z" })).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(await revokeSensitiveAccess("invalide")).toEqual({ ok: false, error: "invalid" });
    expect(await resendSensitiveAccessNotice("invalide")).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("refuse le super administrateur et la session absente", async () => {
    mocks.authority.mockResolvedValue({ isPrincipalPastor: false });
    expect(await grantSensitiveAccess(input)).toEqual({ ok: false, error: "refused" });
    expect(await revokeSensitiveAccess(id)).toEqual({ ok: false, error: "refused" });
    expect(await resendSensitiveAccessNotice(id)).toBe(false);
    mocks.access.mockResolvedValue({ ok: false });
    expect(await grantSensitiveAccess(input)).toEqual({ ok: false, error: "refused" });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("enregistre dans l’église active puis envoie l’avis", async () => {
    rpc.mockResolvedValue({ data: id, error: null });
    expect(await grantSensitiveAccess(input)).toEqual({ ok: true, noticeSent: true });
    expect(rpc).toHaveBeenCalledWith("grant_sensitive_access", {
      p_church: church,
      p_membership: id,
      p_scope: "pastoral_notes",
      p_reason: "Accord fictif",
    });
    expect(mocks.notice).toHaveBeenCalledWith(
      expect.anything(),
      id,
      "Église fictive",
      "America/Toronto",
    );
  });
  it("transmet une expiration explicite", async () => {
    rpc.mockResolvedValue({ data: id, error: null });
    const expiry = new Date(Date.now() + 86400000).toISOString();
    await grantSensitiveAccess({ ...input, expiresAt: expiry });
    expect(rpc.mock.calls[0]?.[1]).toMatchObject({ p_expires_at: expiry });
  });
  it("signale un doublon et respecte un refus SQL", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "23505" } });
    expect(await grantSensitiveAccess(input)).toEqual({ ok: false, error: "duplicate" });
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await grantSensitiveAccess(input)).toEqual({ ok: false, error: "refused" });
    expect(await revokeSensitiveAccess(id)).toEqual({ ok: false, error: "refused" });
    expect(mocks.notice).not.toHaveBeenCalled();
  });
  it("signale un bénéficiaire encore à configurer", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "23514" } });
    expect(await grantSensitiveAccess(input)).toEqual({ ok: false, error: "invalid" });
    expect(mocks.notice).not.toHaveBeenCalled();
  });
  it("un avis échoué n’annule pas le retrait", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    mocks.notice.mockResolvedValue(false);
    expect(await revokeSensitiveAccess(id)).toEqual({ ok: true, noticeSent: false });
    expect(rpc).toHaveBeenCalledWith("revoke_sensitive_access", { p_grant: id });
  });
  it("un retrait déjà fait ne renvoie pas un avis", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    expect(await revokeSensitiveAccess(id)).toEqual({
      ok: true,
      noticeSent: false,
      unchanged: true,
    });
    expect(mocks.notice).not.toHaveBeenCalled();
  });
  it("permet de renvoyer explicitement un avis", async () => {
    expect(await resendSensitiveAccessNotice(id)).toBe(true);
    expect(mocks.notice).toHaveBeenCalledOnce();
  });
  it("ne divulgue aucune exception technique", async () => {
    rpc.mockRejectedValue(new Error("motif confidentiel fictif"));
    expect(await grantSensitiveAccess(input)).toEqual({ ok: false, error: "technical" });
    expect(await revokeSensitiveAccess(id)).toEqual({ ok: false, error: "technical" });
  });
});
