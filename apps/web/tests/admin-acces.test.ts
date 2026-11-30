import { beforeEach, describe, expect, it, vi } from "vitest";

// L'accès à l'administration, décidé à un seul endroit (lib/admin/acces.ts) : le gabarit et la connexion posent la
// même question, pour que la connexion ne dise jamais « connecté » quand /admin renvoie à la connexion (boucle).
// Lot P6 · P6-02 : les églises, la session active, l'église active et la fiche viennent d'UN appel (getAdminContext).
const auth = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  getAdminContext: vi.fn(),
}));
vi.mock("../lib/auth", () => auth);
// Lot E3 · Le verrou d'inactivité et l'âge du code : simulés ici (testés dans verrou-administration.test.ts)
const verrou = vi.hoisted(() => ({ administrationVerrouillee: vi.fn() }));
vi.mock("../lib/admin/verrou", () => verrou);

import { estRefusInattendu, verifierAccesAdmin } from "../lib/admin/acces";
import type { AdminContext } from "../lib/auth";

const UTILISATEUR = { userId: "ab000000-0000-4000-8000-000000000002", aal: "aal2" };
const EGLISE = {
  id: "0c000000-0000-4000-8000-000000000002",
  name: "Église test",
  timezone: "America/Toronto",
  isSuperAdmin: true,
};
const PERSONNE = { id: "ad000000-0000-4000-8000-000000000002", firstName: "P", lastName: "T" };

const CONTEXTE: AdminContext = {
  sessionActive: true,
  churches: [EGLISE],
  activeChurch: EGLISE,
  person: PERSONNE,
  roles: ["super_admin"],
  isPrincipalPastor: false,
  modules: ["presences"],
  hasSensitiveNotes: false,
};
const contexte = (changement: Partial<AdminContext> | null) =>
  auth.getAdminContext.mockResolvedValue(
    changement === null ? null : { ...CONTEXTE, ...changement },
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  auth.getSessionUser.mockResolvedValue(UTILISATEUR);
  verrou.administrationVerrouillee.mockResolvedValue(false);
  contexte({});
});

// Lot E3 · aal2 ne suffit plus : administration verrouillée (inactivité) ou code de plus de 12 heures → « code »
it("aal2 mais administration verrouillée : refusé (« code » : le code seulement)", async () => {
  verrou.administrationVerrouillee.mockResolvedValue(true);
  expect(await verifierAccesAdmin()).toEqual({ ok: false, raison: "code" });
});
it("aal1 : « aal1 » d'abord, le verrou n'est pas lu", async () => {
  auth.getSessionUser.mockResolvedValue({ ...UTILISATEUR, aal: "aal1" });
  expect(await verifierAccesAdmin()).toEqual({ ok: false, raison: "aal1" });
  expect(verrou.administrationVerrouillee).not.toHaveBeenCalled();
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
    ["aucun rôle d'administration ici", "aucune_eglise", () => contexte({ churches: [] })],
    [
      "mot de passe seulement (aal1)",
      "aal1",
      () => auth.getSessionUser.mockResolvedValue({ ...UTILISATEUR, aal: "aal1" }),
    ],
    [
      "cet appareil a été déconnecté à distance (V02-16)",
      "session",
      () => contexte({ sessionActive: false, activeChurch: null, person: null }),
    ],
    ["le contexte ne se lit pas (erreur de la base)", "session", () => contexte(null)],
    ["l'église active ne se lit pas", "eglise_active", () => contexte({ activeChurch: null })],
    ["la fiche ne se lit pas", "fiche", () => contexte({ person: null })],
  ])("%s : refusé (« %s »)", async (_cas, raison, preparer) => {
    preparer();
    expect(await verifierAccesAdmin()).toEqual({ ok: false, raison });
  });

  it("aal1 : refusé même si le contexte contient l'église et la fiche (rien n'est rendu)", async () => {
    auth.getSessionUser.mockResolvedValue({ ...UTILISATEUR, aal: "aal1" });
    expect(await verifierAccesAdmin()).toEqual({ ok: false, raison: "aal1" });
  });

  it("un seul appel à la base pour décider (P6-02)", async () => {
    await verifierAccesAdmin();
    expect(auth.getAdminContext).toHaveBeenCalledTimes(1);
  });

  it("un refus INATTENDU (rôle présent, église ou fiche illisible) est journalisé", async () => {
    contexte({ person: null });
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
