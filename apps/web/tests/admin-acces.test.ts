import { beforeEach, describe, expect, it, vi } from "vitest";

// L'accès à l'administration, décidé à un seul endroit (lib/admin/acces.ts) : le gabarit et la connexion posent la
// même question, pour que la connexion ne dise jamais « connecté » quand /admin renvoie à la connexion (boucle).
const auth = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  getAdminChurchIds: vi.fn(),
  getActiveChurch: vi.fn(),
  getCurrentPerson: vi.fn(),
  isCurrentSessionActive: vi.fn(),
}));
vi.mock("../lib/auth", () => auth);

import { estRefusInattendu, verifierAccesAdmin } from "../lib/admin/acces";

const UTILISATEUR = { userId: "ab000000-0000-4000-8000-000000000002", aal: "aal2" };
const EGLISE = {
  id: "0c000000-0000-4000-8000-000000000002",
  name: "Église test",
  timezone: "America/Toronto",
  isSuperAdmin: true,
};
const PERSONNE = { id: "ad000000-0000-4000-8000-000000000002", firstName: "P", lastName: "T" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  auth.getSessionUser.mockResolvedValue(UTILISATEUR);
  auth.getAdminChurchIds.mockResolvedValue([EGLISE.id]);
  auth.getActiveChurch.mockResolvedValue(EGLISE);
  auth.getCurrentPerson.mockResolvedValue(PERSONNE);
  auth.isCurrentSessionActive.mockResolvedValue(true);
});

describe("verifierAccesAdmin", () => {
  it("tout est là : accès, avec l'église active et la fiche", async () => {
    expect(await verifierAccesAdmin()).toEqual({
      ok: true,
      utilisateur: UTILISATEUR,
      eglise: EGLISE,
      personne: PERSONNE,
    });
  });

  it.each([
    ["personne n'est connecté", "session", () => auth.getSessionUser.mockResolvedValue(null)],
    [
      "aucun rôle d'administration ici",
      "aucune_eglise",
      () => auth.getAdminChurchIds.mockResolvedValue([]),
    ],
    [
      "mot de passe seulement (aal1)",
      "aal1",
      () => auth.getSessionUser.mockResolvedValue({ ...UTILISATEUR, aal: "aal1" }),
    ],
    [
      "cet appareil a été déconnecté à distance (V02-16)",
      "session",
      () => auth.isCurrentSessionActive.mockResolvedValue(false),
    ],
    [
      "l'église active ne se lit pas",
      "eglise_active",
      () => auth.getActiveChurch.mockResolvedValue(null),
    ],
    ["la fiche ne se lit pas", "fiche", () => auth.getCurrentPerson.mockResolvedValue(null)],
  ])("%s : refusé (« %s »)", async (_cas, raison, preparer) => {
    preparer();
    expect(await verifierAccesAdmin()).toEqual({ ok: false, raison });
  });

  it("aal1 : ni l'église active ni la fiche ne sont lues (rien de plus qu'il ne faut)", async () => {
    auth.getSessionUser.mockResolvedValue({ ...UTILISATEUR, aal: "aal1" });
    await verifierAccesAdmin();
    expect(auth.getActiveChurch).not.toHaveBeenCalled();
    expect(auth.getCurrentPerson).not.toHaveBeenCalled();
  });

  it("un refus INATTENDU (rôle présent, église ou fiche illisible) est journalisé", async () => {
    auth.getCurrentPerson.mockResolvedValue(null);
    await verifierAccesAdmin();
    expect(vi.mocked(console.warn)).toHaveBeenCalledWith(
      JSON.stringify({ evenement: "admin.acces_incoherent", code: "fiche" }),
    );
  });

  it("seuls l'église active et la fiche sont des refus inattendus (erreur technique à la connexion)", () => {
    expect(["session", "aucune_eglise", "aal1"].map((r) => estRefusInattendu(r as never))).toEqual([
      false,
      false,
      false,
    ]);
    expect(estRefusInattendu("eglise_active")).toBe(true);
    expect(estRefusInattendu("fiche")).toBe(true);
  });
});
