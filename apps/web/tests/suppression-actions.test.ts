import { beforeEach, describe, expect, it, vi } from "vitest";

// V05-11 · Suppression Loi 25 : demande écrite et nom exigés (règle 4), la base décide, l'adresse est lue AVANT pour la
// confirmation, et jamais un nom ni un courriel dans le journal.
const { getServerSupabase, getActiveChurchAuthority, getCurrentCommunity, sendEmail } = vi.hoisted(
  () => ({
    getServerSupabase: vi.fn(),
    getActiveChurchAuthority: vi.fn(),
    getCurrentCommunity: vi.fn(),
    sendEmail: vi.fn(),
  }),
);
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/auth", () => ({ getActiveChurchAuthority }));
vi.mock("../lib/community", () => ({ getCurrentCommunity }));
vi.mock("../lib/email", async (original) => ({ ...(await original()), sendEmail }));
vi.mock("../lib/courriels/suppression", () => ({
  courrielDeSuppression: vi.fn(async () => ({
    subject: "Votre fiche a été supprimée",
    text: "t",
    html: "h",
  })),
}));

import { supprimerFiche } from "../app/admin/(espace)/fideles/actions";

const ID = "ae000000-0000-4000-8000-000000000001";
const PRET = { etat: "pret" } as const;
const rpc = vi.fn();
let email: string | null = "connexion@test.local";
const from = (table: string) => ({
  select: () => ({
    eq: () => ({
      maybeSingle: async () =>
        table === "memberships"
          ? { data: { person_id: "ad000000-0000-4000-8000-000000000001" } }
          : { data: { email } },
    }),
  }),
});
const form = (valeurs: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(valeurs)) f.set(k, v);
  return f;
};
const VALIDE = { membershipId: ID, demandeEcrite: "oui", confirmation: "Fidèle Connexion" };

let journal: { mock: { calls: unknown[][] } };
beforeEach(() => {
  vi.clearAllMocks();
  journal = vi.spyOn(console, "warn").mockImplementation(() => {});
  email = "connexion@test.local";
  getServerSupabase.mockResolvedValue({ rpc, from });
  getActiveChurchAuthority.mockResolvedValue({
    eglise: { id: "0c", name: "Vases d'honneur Saint-Hyacinthe" },
  });
  getCurrentCommunity.mockResolvedValue(null);
  rpc.mockResolvedValue({ data: null, error: null });
  sendEmail.mockResolvedValue(undefined);
});

describe("supprimerFiche", () => {
  it("supprime, puis envoie la confirmation à l'adresse lue avant", async () => {
    expect(await supprimerFiche(PRET, form(VALIDE))).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("delete_person_loi25", {
      p_membership: ID,
      p_confirmation: "Fidèle Connexion",
    });
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: "connexion@test.local" }));
  });
  it("sans courriel : supprimée, sans envoi", async () => {
    email = null;
    expect(await supprimerFiche(PRET, form(VALIDE))).toEqual({ etat: "fait" });
    expect(sendEmail).not.toHaveBeenCalled();
  });
  it("l'envoi échoue : la suppression reste faite, l'adresse n'est pas journalisée", async () => {
    sendEmail.mockRejectedValue(new Error("connexion@test.local"));
    expect(await supprimerFiche(PRET, form(VALIDE))).toEqual({ etat: "fait" });
    expect(journal.mock.calls.map((c) => String(c[0])).join("\n")).not.toMatch(
      /connexion@test|Fidèle/,
    );
  });
  it("sans la demande écrite : refusé sans appeler la base", async () => {
    expect(await supprimerFiche(PRET, form({ ...VALIDE, demandeEcrite: "" }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
  it.each([
    ["nom qui ne correspond pas", "23514", "formulaire"],
    ["rôle, enfants ou autre église", "23503", "lie"],
    ["pas super admin", "42501", "refus"],
  ])("%s : « %s » → %s, sans courriel", async (_cas, code, erreur) => {
    rpc.mockResolvedValue({ data: null, error: { code, message: "x" } });
    expect(await supprimerFiche(PRET, form(VALIDE))).toEqual({ etat: "erreur", erreur });
    expect(sendEmail).not.toHaveBeenCalled();
  });
});
