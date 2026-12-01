import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot G2 · Le code de l'application avant un changement sensible : facteur de la session, 5 essais au plus, fermé
// par défaut.
const { estBloque, noterEchec, effacerEchecs } = vi.hoisted(() => ({
  estBloque: vi.fn(),
  noterEchec: vi.fn(),
  effacerEchecs: vi.fn(),
}));
vi.mock("../lib/securite/blocage", () => ({ estBloque, noterEchec, effacerEchecs }));

import { verifierCodeTotp } from "../lib/securite/code-totp";

const challengeAndVerify = vi.fn();
const listFactors = vi.fn();
const supabase = { auth: { mfa: { challengeAndVerify, listFactors } } } as never;

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  estBloque.mockResolvedValue(false);
  noterEchec.mockResolvedValue(false);
  listFactors.mockResolvedValue({ data: { totp: [{ id: "facteur" }] } });
  challengeAndVerify.mockResolvedValue({ error: null });
});

describe("verifierCodeTotp", () => {
  it("le bon code : ok, les échecs sont effacés", async () => {
    expect(await verifierCodeTotp(supabase, "ca", "a@test.local", "123456")).toBe("ok");
    expect(challengeAndVerify).toHaveBeenCalledWith({ factorId: "facteur", code: "123456" });
    expect(effacerEchecs).toHaveBeenCalled();
  });
  it("un mauvais code : noté ; le 5e bloque", async () => {
    challengeAndVerify.mockResolvedValue({ error: { message: "x" } });
    expect(await verifierCodeTotp(supabase, "ca", "a@test.local", "000000")).toBe("code");
    noterEchec.mockResolvedValueOnce(true);
    expect(await verifierCodeTotp(supabase, "ca", "a@test.local", "000000")).toBe("bloque");
  });
  it("déjà bloqué, sans facteur, ou une panne : jamais « ok »", async () => {
    estBloque.mockResolvedValueOnce(true);
    expect(await verifierCodeTotp(supabase, "ca", "a@test.local", "123456")).toBe("bloque");
    listFactors.mockResolvedValueOnce({ data: { totp: [] } });
    expect(await verifierCodeTotp(supabase, "ca", "a@test.local", "123456")).toBe("technique");
    estBloque.mockRejectedValueOnce(new Error("panne"));
    expect(await verifierCodeTotp(supabase, "ca", "a@test.local", "123456")).toBe("technique");
  });
});
