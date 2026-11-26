import { beforeEach, describe, expect, it, vi } from "vitest";

// « Mon église » (V06-01) : les départements de SON église et SES adhésions seulement. Un pasteur ou un super admin lit
// par la RLS toutes les adhésions de son église (et les départements de toutes ses églises) : sans ces filtres, il
// verrait « Membre » sur des départements dont il ne fait pas partie.
const { getServerSupabase, getCurrentCommunity, getCurrentPerson } = vi.hoisted(() => ({
  getServerSupabase: vi.fn(),
  getCurrentCommunity: vi.fn(),
  getCurrentPerson: vi.fn(),
}));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/community", () => ({ getCurrentCommunity }));
vi.mock("../lib/auth", () => ({ getCurrentPerson }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (cle: string) => cle }));
vi.mock("../app/admin/(espace)/formulaire-admin", () => ({ FormulaireAdmin: () => null }));
vi.mock("../app/departements/actions", () => ({
  demanderDepartement: vi.fn(),
  quitterDepartement: vi.fn(),
}));

import EglisePage from "../app/(fidele)/eglise/page";

const EGLISE = "0c000000-0000-4000-8000-000000000001";
const AUTRE_EGLISE = "0c000000-0000-4000-8000-000000000002";
const APPARTENANCE = "0d000000-0000-4000-8000-000000000001";
const AUTRE_APPARTENANCE = "0d000000-0000-4000-8000-000000000002";
const PERSONNE = "0b000000-0000-4000-8000-000000000001";

// Un client fictif qui note chaque table lue et ses filtres, et rend une réponse par table. La réponse d'une table
// peut être retenue (« retenues ») : sa promesse ne se résout qu'à la demande, pour vérifier ce qui part en parallèle.
type Appel = { table: string; filtres: [string, ...unknown[]][] };
let appels: Appel[] = [];
const reponses: Record<string, unknown[]> = {};
let retenues: Record<string, Promise<void>> = {};
// my_home_church (lot P2) : l'appartenance de la personne connectée, par une fonction de la base
function rpc(nom: string, args: unknown) {
  appels.push({ table: nom, filtres: [["args", args]] });
  const attente = retenues[nom] ?? Promise.resolve();
  return attente.then(() => ({ data: reponses[nom] ?? [], error: null }));
}
function from(table: string) {
  const appel: Appel = { table, filtres: [] };
  appels.push(appel);
  const fin = { data: reponses[table] ?? [], error: null };
  const attente = retenues[table] ?? Promise.resolve();
  const requete: Record<string, unknown> = {
    then: (ok: (v: typeof fin) => unknown, ko?: (e: unknown) => unknown) =>
      attente.then(() => fin).then(ok, ko),
  };
  for (const m of ["select", "eq", "in", "is", "order", "limit"])
    requete[m] = (...a: unknown[]) => (appel.filtres.push([m, ...a]), requete);
  return requete;
}

// Ce que la page affiche : chaque formulaire de département (son identifiant et son bouton), et le texte « aucun »
type Noeud = { type?: unknown; props?: Record<string, unknown> } | null | undefined;
function parcourir(noeud: unknown, visite: (n: Noeud) => void): void {
  if (Array.isArray(noeud)) return noeud.forEach((n) => parcourir(n, visite));
  if (noeud === null || typeof noeud !== "object") return;
  const n = noeud as Noeud;
  visite(n);
  parcourir(n?.props?.children, visite);
}
async function affichage() {
  const arbre = await EglisePage();
  const departements: { id: unknown; bouton: unknown }[] = [];
  let aucun = false;
  parcourir(arbre, (n) => {
    if (n?.props?.bouton !== undefined) {
      const champ = n.props.children as { props: { value: unknown } };
      departements.push({ id: champ.props.value, bouton: n.props.bouton });
    }
    if (n?.props?.children === "aucun") aucun = true;
  });
  return { departements, aucun };
}

beforeEach(() => {
  appels = [];
  retenues = {};
  reponses.my_home_church = [
    {
      person_id: PERSONNE,
      membership_id: APPARTENANCE,
      church_id: EGLISE,
      church_name: "Église fictive",
      timezone: "America/Toronto",
    },
  ];
  reponses.departments = [{ id: "d1", name: "Accueil", church_id: EGLISE }];
  reponses.group_members = [];
  getCurrentCommunity.mockResolvedValue({ id: "0a000000-0000-4000-8000-000000000001" });
  getCurrentPerson.mockResolvedValue({ id: PERSONNE, firstName: "Grâce", lastName: "Fictive" });
  getServerSupabase.mockResolvedValue({ from, rpc });
});

describe("Mon église : les départements et les adhésions de la personne", () => {
  it("filtre les adhésions sur SA fiche (jointure vers memberships) et l'appartenance sur SA fiche", async () => {
    await EglisePage();
    const departements = appels.find((a) => a.table === "departments");
    const adhesions = appels.find((a) => a.table === "group_members");
    expect(departements?.filtres).toContainEqual(["select", "id, name, church_id"]);
    expect(departements?.filtres).toContainEqual(["is", "archived_at", null]);
    expect(adhesions?.filtres).toContainEqual([
      "select",
      "group_id, status, membership_id, memberships!inner(person_id)",
    ]);
    expect(adhesions?.filtres).toContainEqual(["eq", "memberships.person_id", PERSONNE]);
    expect(adhesions?.filtres).toContainEqual(["eq", "group_type", "department"]);
    expect(adhesions?.filtres).toContainEqual(["in", "status", ["pending", "active"]]);
    // L'appartenance est celle de SA fiche (lot P2 : my_home_church la retrouve elle-même, dans CETTE communauté)
    const appartenance = appels.find((a) => a.table === "my_home_church");
    expect(appartenance?.filtres).toContainEqual([
      "args",
      { p_community: "0a000000-0000-4000-8000-000000000001" },
    ]);
  });

  it("les trois lectures partent ensemble, sans attendre l'appartenance (un seul aller-retour)", async () => {
    let libererAppartenance = () => {};
    retenues.my_home_church = new Promise<void>((resolve) => (libererAppartenance = resolve));
    const page = EglisePage();
    await vi.waitFor(() =>
      expect(appels.map((a) => a.table).sort()).toEqual([
        "departments",
        "group_members",
        "my_home_church",
      ]),
    );
    // L'appartenance n'est toujours pas rendue : les deux autres lectures ne l'ont pas attendue
    libererAppartenance();
    await page;
    expect(appels).toHaveLength(3);
  });

  it("n'affiche que les départements de SON église, avec SES statuts", async () => {
    reponses.departments = [
      { id: "d1", name: "Accueil", church_id: EGLISE },
      { id: "d2", name: "Chorale", church_id: EGLISE },
      { id: "d3", name: "Louange", church_id: EGLISE },
      { id: "dx", name: "Médias", church_id: AUTRE_EGLISE },
    ];
    reponses.group_members = [
      { group_id: "d1", status: "active", membership_id: APPARTENANCE },
      { group_id: "d2", status: "pending", membership_id: APPARTENANCE },
      // Son adhésion dans une AUTRE église (autre appartenance) : sans effet ici
      { group_id: "dx", status: "active", membership_id: AUTRE_APPARTENANCE },
      { group_id: "d3", status: "active", membership_id: AUTRE_APPARTENANCE },
    ];
    const { departements, aucun } = await affichage();
    expect(aucun).toBe(false);
    expect(departements).toEqual([
      { id: "d1", bouton: "quitter" },
      { id: "d2", bouton: "retirer" },
      { id: "d3", bouton: "demander" },
    ]);
  });

  it("sans appartenance active : la liste est vide, même si la base rend des départements", async () => {
    reponses.my_home_church = [];
    reponses.group_members = [{ group_id: "d1", status: "active", membership_id: APPARTENANCE }];
    const { departements, aucun } = await affichage();
    expect(departements).toEqual([]);
    expect(aucun).toBe(true);
  });
});
