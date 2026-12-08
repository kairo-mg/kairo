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

// Ce que la page affiche : chaque formulaire de département (son identifiant et son bouton), et le texte « aucun ».
// Lot P3 (suite) · Les départements sont rendus sous <Suspense> par un composant asynchrone (contenu-eglise.tsx) : le
// parcours le rend comme React le ferait (en appelant la fonction avec ses propriétés), puis continue dans son arbre.
type Noeud = { type?: unknown; props?: Record<string, unknown> } | null | undefined;
async function parcourir(noeud: unknown, visite: (n: Noeud) => void): Promise<void> {
  if (Array.isArray(noeud)) {
    for (const n of noeud) await parcourir(n, visite);
    return;
  }
  if (noeud === null || typeof noeud !== "object") return;
  const n = noeud as Noeud;
  visite(n);
  if (typeof n?.type === "function" && n.type.name === "ContenuEglise") {
    const rendu: unknown = await (n.type as (p: unknown) => Promise<unknown>)(n.props);
    await parcourir(rendu, visite);
    return;
  }
  await parcourir(n?.props?.children, visite);
}
async function affichage() {
  const arbre = await EglisePage();
  const departements: { id: unknown; bouton: unknown }[] = [];
  let aucun = false;
  await parcourir(arbre, (n) => {
    if (n?.props?.bouton !== undefined) {
      const champ = n.props.children as { props: { value: unknown } };
      departements.push({ id: champ.props.value, bouton: n.props.bouton });
    }
    if (n?.props?.children === "aucun") aucun = true;
  });
  return { departements, aucun };
}

const D1 = "df000000-0000-4000-8000-000000000001";
const D2 = "df000000-0000-4000-8000-000000000002";
const D3 = "df000000-0000-4000-8000-000000000003";
const COMMUNAUTE = "0a000000-0000-4000-8000-000000000001";

beforeEach(() => {
  appels = [];
  retenues = {};
  // Lot P2 (suite) · fidele_eglise : les départements de SON église et le statut de SES adhésions, en un appel. Le
  // filtrage (son église, sa fiche, son appartenance) est dans la fonction SQL : supabase/tests/fidele_eglise.test.sql.
  reponses.fidele_eglise = {
    church_id: EGLISE,
    departments: [{ id: D1, name: "Accueil (fictif)", status: null }],
  } as unknown as unknown[];
  getCurrentCommunity.mockResolvedValue({ id: COMMUNAUTE });
  getCurrentPerson.mockResolvedValue({ id: PERSONNE, firstName: "Grâce", lastName: "Fictive" });
  getServerSupabase.mockResolvedValue({ from, rpc });
});

describe("Mon église : les départements et les adhésions de la personne", () => {
  it("lit l'écran par fidele_eglise, pour CETTE communauté, sans aucune lecture de table", async () => {
    await EglisePage();
    expect(appels).toEqual([
      { table: "fidele_eglise", filtres: [["args", { p_community: COMMUNAUTE }]] },
    ]);
  });

  it("l'écran part EN MÊME TEMPS que la fiche (un seul aller-retour)", async () => {
    let libererFiche = () => {};
    const fiche = new Promise<void>((resolve) => (libererFiche = resolve));
    getCurrentPerson.mockImplementation(async () => {
      await fiche;
      return { id: PERSONNE, firstName: "Grâce", lastName: "Fictive" };
    });
    const page = EglisePage();
    // La fiche n'est pas encore rendue : fidele_eglise est pourtant déjà parti
    await vi.waitFor(() => expect(appels.map((a) => a.table)).toEqual(["fidele_eglise"]));
    libererFiche();
    await page;
    expect(appels).toHaveLength(1);
  });

  it("affiche chaque département avec le bon bouton selon SON statut", async () => {
    reponses.fidele_eglise = {
      church_id: EGLISE,
      departments: [
        { id: D1, name: "Accueil (fictif)", status: "active" },
        { id: D2, name: "Chorale (fictif)", status: "pending" },
        { id: D3, name: "Louange (fictif)", status: null },
      ],
    } as unknown as unknown[];
    const { departements, aucun } = await affichage();
    expect(aucun).toBe(false);
    expect(departements).toEqual([
      { id: D1, bouton: "quitter" },
      { id: D2, bouton: "retirer" },
      { id: D3, bouton: "rejoindre" },
    ]);
  });

  it("sans appartenance : aucun département", async () => {
    reponses.fidele_eglise = { church_id: null, departments: [] } as unknown as unknown[];
    expect(await affichage()).toEqual({ departements: [], aucun: true });
  });

  it("une réponse illisible n'affiche rien plutôt qu'à moitié (règle 4)", async () => {
    reponses.fidele_eglise = {
      church_id: EGLISE,
      departments: [{ id: D1, name: "Accueil (fictif)", status: "left" }],
    } as unknown as unknown[];
    expect(await affichage()).toEqual({ departements: [], aucun: true });
  });

  it("sans fiche dans cette communauté : vers la connexion", async () => {
    getCurrentPerson.mockResolvedValue(null);
    await expect(EglisePage()).rejects.toThrow(/NEXT_REDIRECT/);
  });
});
