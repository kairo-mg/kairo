import { beforeEach, describe, expect, it, vi } from "vitest";

// V03-07 · Ces tests vérifient les données transmises et les refus de l'action, sans base réelle.
// Les autorisations SQL et la révocation des cartes sont vérifiées dans welcome_cards.test.sql.
// vi.hoisted prépare les doublures avant que Vitest charge le module de l'action.
const { getServerSupabase, getActiveChurchAuthority } = vi.hoisted(() => ({
  getServerSupabase: vi.fn(),
  getActiveChurchAuthority: vi.fn(),
}));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/auth", () => ({ getActiveChurchAuthority }));
import {
  createWelcomeMembership,
  issueMemberCard,
} from "../app/admin/(espace)/fideles/welcome-actions";
const rpc = vi.fn();
const id = "ae000000-0000-4000-8000-000000000009";
const form = (values: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
};
const valid = {
  firstName: "Aînée",
  lastName: "Fictive",
  sex: "female",
  consent: "oui",
  consentVersion: "v1",
};
// Chaque cas repart d'une session autorisée ; il remplace seulement la réponse utile au scénario testé.
beforeEach(() => {
  vi.clearAllMocks();
  getActiveChurchAuthority.mockResolvedValue({ eglise: { id: "church" } });
  getServerSupabase.mockResolvedValue({
    rpc,
    // Cette chaîne reproduit uniquement la lecture de l'église de l'appartenance ciblée.
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: { church_id: "church" } }) }),
      }),
    }),
  });
  rpc.mockResolvedValue({ data: id, error: null });
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
describe("création à l'accueil", () => {
  it("revalide le consentement avant tout accès", async () => {
    expect(
      await createWelcomeMembership({ state: "ready" }, form({ ...valid, consent: "" })),
    ).toEqual({ state: "error" });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("utilise l'église active et ne crée pas de compte", async () => {
    expect(await createWelcomeMembership({ state: "ready" }, form(valid))).toEqual({
      state: "created",
      membershipId: id,
    });
    expect(rpc).toHaveBeenCalledWith("create_welcome_membership", {
      p_church: "church",
      p_first_name: "Aînée",
      p_last_name: "Fictive",
      p_sex: "female",
      p_consent_version: "v1",
    });
  });
  // 42501 désigne un refus PostgreSQL : l’action doit le rendre lisible au formulaire.
  it("rend le refus de la base", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await createWelcomeMembership({ state: "ready" }, form(valid))).toEqual({
      state: "error",
    });
  });
  it("sans session : refuse", async () => {
    getServerSupabase.mockResolvedValue(null);
    expect(await createWelcomeMembership({ state: "ready" }, form(valid))).toEqual({
      state: "error",
    });
  });
});
describe("carte personnelle", () => {
  it("refuse un identifiant trafiqué", async () => {
    expect(await issueMemberCard({ state: "ready" }, form({ membershipId: "autre" }))).toEqual({
      state: "error",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("produit le QR uniquement après autorisation SQL", async () => {
    rpc
      .mockResolvedValueOnce({ data: [{ membership_id: id }], error: null })
      .mockResolvedValueOnce({ data: "jeton-opaque", error: null });
    expect(await issueMemberCard({ state: "ready" }, form({ membershipId: id }))).toMatchObject({
      state: "issued",
      image: expect.stringContaining("data:image/svg+xml;base64,"),
    });
  });
  it("refuse une carte interdite", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await issueMemberCard({ state: "ready" }, form({ membershipId: id }))).toEqual({
      state: "error",
    });
  });
});
