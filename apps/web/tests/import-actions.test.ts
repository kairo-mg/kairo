import ExcelJS from "exceljs";
import { beforeEach, describe, expect, it, vi } from "vitest";

// V08-13 · La simulation de l'import : le fichier est validé (Zod) AVANT tout, seul le super admin simule, le rapport
// compte les lignes prêtes et rejetées, rien n'est écrit en base et aucun nom ni courriel ne va au journal.
const mocks = vi.hoisted(() => ({ access: vi.fn(), db: vi.fn() }));
vi.mock("../lib/admin/acces", () => ({ verifierAccesAdmin: mocks.access }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase: mocks.db }));
import { simulerImportMembres } from "../app/admin/(espace)/import/actions";

const PRET = { etat: "pret" } as const;
const EGLISE = "0c000000-0000-4000-8000-000000000001";
const ecritures = {
  insert: vi.fn(),
  update: vi.fn(),
  upsert: vi.fn(),
  delete: vi.fn(),
  rpc: vi.fn(),
};

// Une requête Supabase factice : chaque méthode de filtre renvoie la requête, et l'attente rend les données de la table
function requete(data: unknown[]) {
  const q: Record<string, unknown> = {};
  for (const m of ["select", "eq", "is", "not"]) q[m] = vi.fn(() => q);
  q.then = (resoudre: (v: unknown) => unknown) => resoudre({ data, error: null });
  return q;
}

async function classeur(lignes: unknown[][]): Promise<File> {
  const c = new ExcelJS.Workbook();
  const f = c.addWorksheet("Membres");
  lignes.forEach((l) => f.addRow(l));
  const contenu = await c.xlsx.writeBuffer();
  return new File([contenu], "membres.xlsx");
}
function formulaire(fichier: File | string) {
  const f = new FormData();
  f.set("fichier", fichier);
  return f;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.access.mockResolvedValue({ ok: true, eglise: { id: EGLISE, isSuperAdmin: true } });
  mocks.db.mockResolvedValue({
    ...ecritures,
    from: (table: string) =>
      table === "tribes" ? requete([{ name: "Tribu 1" }]) : requete([{ email: "deja@test.local" }]),
  });
});

describe("simulation de l'import", () => {
  it("refuse un fichier absent, vide ou qui n'est pas un .xlsx, sans appeler la base", async () => {
    expect(await simulerImportMembres(PRET, formulaire("texte"))).toEqual({
      etat: "erreur",
      erreur: "fichier",
    });
    expect(await simulerImportMembres(PRET, formulaire(new File(["x"], "membres.csv")))).toEqual({
      etat: "erreur",
      erreur: "fichier",
    });
    expect(await simulerImportMembres(PRET, formulaire(new File([], "vide.xlsx")))).toEqual({
      etat: "erreur",
      erreur: "fichier",
    });
    expect(mocks.db).not.toHaveBeenCalled();
  });

  it("refuse qui n'est pas super admin", async () => {
    mocks.access.mockResolvedValue({ ok: true, eglise: { id: EGLISE, isSuperAdmin: false } });
    const f = await classeur([["Prénom", "Nom"]]);
    expect(await simulerImportMembres(PRET, formulaire(f))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
    mocks.access.mockResolvedValue({ ok: false });
    expect(await simulerImportMembres(PRET, formulaire(f))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
  });

  it("un fichier qui ne se lit pas comme un classeur : « illisible »", async () => {
    const f = new File(["pas un classeur"], "faux.xlsx");
    expect(await simulerImportMembres(PRET, formulaire(f))).toEqual({
      etat: "erreur",
      erreur: "illisible",
    });
  });

  it("rend le rapport, n'écrit rien et ne journalise que des comptes", async () => {
    const journal = vi.spyOn(console, "warn").mockImplementation(() => {});
    const f = await classeur([
      ["Prénom", "Nom", "Courriel", "Tribu", "Statut", "Remarque"],
      ["Alice", "Fictive", "alice@test.local", "Tribu 1", "Membre", "x"],
      ["", "Sansprenom", "b@test.local", "", "", ""],
      ["Déjà", "Inscrite", "deja@test.local", "", "", ""],
      ["Carl", "Fictif", "carl@test.local", "Tribu 9", "", ""],
    ]);
    const etat = await simulerImportMembres(PRET, formulaire(f));
    expect(etat).toMatchObject({
      etat: "fait",
      rapport: {
        total: 4,
        valides: 1,
        rejeteesTotal: 3,
        parStatut: { member: 1 },
        colonnesIgnorees: ["Remarque"],
      },
    });
    if (etat.etat !== "fait") throw new Error("rapport attendu");
    expect(etat.rapport.rejetees).toEqual([
      { ligne: 3, raisons: ["prenom"] },
      { ligne: 4, raisons: ["dejaInscrit"] },
      { ligne: 5, raisons: ["tribuInconnue"] },
    ]);
    for (const e of Object.values(ecritures)) expect(e).not.toHaveBeenCalled();
    const lignes = journal.mock.calls.map((c) => String(c[0])).join("\n");
    expect(lignes).toContain("import.simulation");
    expect(lignes).not.toMatch(/Alice|Fictive|@test\.local/);
    journal.mockRestore();
  });
});
