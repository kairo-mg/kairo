import ExcelJS from "exceljs";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot 29 · La saisie des dons (V07-04) et les exports Excel (V07-09) : Zod avant la base (règle 4), montants en cents,
// classeurs fabriqués par le serveur (contenu relu ici avec ExcelJS), route protégée (origine, période, droits de la
// base), jamais le contenu dans le journal.
const { getServerSupabase, getServerSupabaseLong, verifierAccesAdmin, journaliserErreur } =
  vi.hoisted(() => ({
    getServerSupabase: vi.fn(),
    getServerSupabaseLong: vi.fn(),
    verifierAccesAdmin: vi.fn(),
    journaliserErreur: vi.fn(),
  }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase, getServerSupabaseLong }));
vi.mock("../lib/admin/acces", () => ({ verifierAccesAdmin }));
vi.mock("../lib/journal", () => ({ journaliserErreur, journaliser: vi.fn() }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (cle: string) => cle }));

import {
  enregistrerDonNominatif,
  enregistrerQuetes,
  retirerDon,
} from "../app/admin/(espace)/dons/actions";
import { POST as exporterDons } from "../app/admin/(espace)/exports/dons/route";
import { POST as exporterPresences } from "../app/admin/(espace)/exports/presences/route";
import { classeurDons, classeurPresences } from "../lib/exports/excel";

const EGLISE = "0c000000-0000-4000-8000-000000000001";
const DIME = "d0c00000-0000-4000-8000-000000000001";
const OFFRANDE = "d0c00000-0000-4000-8000-000000000002";
const COMPTANT = "d0d00000-0000-4000-8000-000000000001";
const CULTE = "a7200029-0000-4000-8000-000000000001";
const PRET = { etat: "pret" } as const;
const t = (cle: string) => cle;
const rpc = vi.fn();
const form = (valeurs: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(valeurs)) f.set(k, v);
  return f;
};
async function lire(fichier: Buffer) {
  const classeur = new ExcelJS.Workbook();
  await classeur.xlsx.load(new Uint8Array(fichier).buffer);
  return classeur;
}

beforeEach(() => {
  vi.clearAllMocks();
  rpc.mockResolvedValue({ data: 2, error: null });
  getServerSupabase.mockResolvedValue({ rpc });
  getServerSupabaseLong.mockResolvedValue({ rpc });
  verifierAccesAdmin.mockResolvedValue({
    ok: true,
    eglise: { id: EGLISE, timezone: "America/Toronto" },
  });
});

describe("les quêtes d'un culte (V07-04)", () => {
  it("un montant par catégorie, les cases vides ignorées, en cents", async () => {
    const etat = await enregistrerQuetes(
      PRET,
      form({
        serviceId: CULTE,
        methodId: COMPTANT,
        [`montant:${DIME}`]: "450",
        [`montant:${OFFRANDE}`]: "125,75",
        "montant:d0c00000-0000-4000-8000-000000000003": " ",
      }),
    );
    expect(etat).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("record_offerings", {
      p_church: EGLISE,
      p_service: CULTE,
      p_method: COMPTANT,
      p_items: [
        { category: DIME, amount_cents: 45000 },
        { category: OFFRANDE, amount_cents: 12575 },
      ],
    });
  });
  it("aucun montant, un montant faux ou une catégorie inventée : refusé avant la base", async () => {
    for (const valeurs of <Record<string, string>[]>[
      { serviceId: CULTE, methodId: COMPTANT },
      { serviceId: CULTE, methodId: COMPTANT, [`montant:${DIME}`]: "12,345" },
      { serviceId: CULTE, methodId: COMPTANT, "montant:pas-un-id": "10" },
      { serviceId: "x", methodId: COMPTANT, [`montant:${DIME}`]: "10" },
    ]) {
      expect(await enregistrerQuetes(PRET, form(valeurs))).toEqual({
        etat: "erreur",
        erreur: "formulaire",
      });
    }
    expect(rpc).not.toHaveBeenCalled();
  });
  it("la base refuse (pas trésorier) : refus", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "42501", message: "refus" } });
    expect(
      await enregistrerQuetes(
        PRET,
        form({ serviceId: CULTE, methodId: COMPTANT, [`montant:${DIME}`]: "10" }),
      ),
    ).toEqual({ etat: "erreur", erreur: "refus" });
  });
});

describe("un don nominatif (V07-04)", () => {
  const don = {
    personId: "ad000000-0000-4000-8000-000000000009",
    categoryId: DIME,
    methodId: COMPTANT,
    montant: "100,00",
    date: "2026-11-22",
  };
  it("va à la base en cents, jamais au journal", async () => {
    expect(await enregistrerDonNominatif(PRET, form(don))).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("record_donation", {
      p_church: EGLISE,
      p_category: DIME,
      p_method: COMPTANT,
      p_amount_cents: 10000,
      p_donated_on: "2026-11-22",
      p_person: don.personId,
    });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "23514", message: "date" } });
    expect(await enregistrerDonNominatif(PRET, form(don))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(JSON.stringify(journaliserErreur.mock.calls)).not.toContain("10000");
  });
  it("un montant ou un donateur faux : refusé avant la base", async () => {
    expect(await enregistrerDonNominatif(PRET, form({ ...don, montant: "-5" }))).toMatchObject({
      etat: "erreur",
    });
    expect(await enregistrerDonNominatif(PRET, form({ ...don, personId: "x" }))).toMatchObject({
      etat: "erreur",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("retirer un don : un identifiant valide", async () => {
    expect(await retirerDon(PRET, form({ id: DIME }))).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("archive_donation", { p_id: DIME });
    expect(await retirerDon(PRET, form({ id: "x" }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
  });
});

describe("les classeurs Excel (V07-09)", () => {
  it("les présences : date et heure dans le fuseau de l'église, libellés traduits", async () => {
    const classeur = await lire(
      await classeurPresences(
        [
          {
            starts_at: "2026-11-22T15:00:00Z",
            service_title: "=Culte (fictif)",
            first_name: "Fidèle",
            last_name: "Test",
            method: "qr_screen",
            is_visitor: false,
            status: "member",
          },
        ],
        t,
        "America/Toronto",
      ),
    );
    const feuille = classeur.getWorksheet("presences.feuille")!;
    expect(feuille.getRow(1).getCell(1).value).toBe("presences.date");
    expect(feuille.getRow(2).values).toEqual([
      undefined,
      "2026-11-22",
      "10:00",
      "=Culte (fictif)",
      "Fidèle",
      "Test",
      "methode.qrScreen",
      "statut.member",
      "non",
    ]);
    // Un titre qui commence par « = » reste du texte, jamais une formule
    expect(feuille.getRow(2).getCell(3).type).toBe(ExcelJS.ValueType.String);
  });
  it("les dons : montants à deux décimales depuis les cents, totaux exacts par catégorie", async () => {
    const ligne = {
      donated_on: "2026-11-22",
      service_title: null,
      category_name: "Dîme",
      method_name: "Comptant",
      currency: "CAD",
      is_named: false,
      donor_name: null,
    };
    const classeur = await lire(
      await classeurDons(
        [
          { ...ligne, amount_cents: 10 },
          { ...ligne, amount_cents: 20, is_named: true, donor_name: "Fidèle Test" },
        ],
        t,
      ),
    );
    const dons = classeur.getWorksheet("dons.feuille")!;
    expect(dons.getRow(2).getCell(5).value).toBe(0.1);
    expect(dons.getColumn(5).numFmt).toBe("#,##0.00");
    expect(dons.getRow(3).getCell(8).value).toBe("Fidèle Test");
    const totaux = classeur.getWorksheet("dons.totaux")!;
    // 10 + 20 cents = 0,30 exactement (jamais 0.30000000000000004)
    expect(totaux.getRow(2).values).toEqual([undefined, "Dîme", 2, 0.3, "CAD"]);
  });
});

describe("la route d'export (V07-09)", () => {
  const demande = (valeurs: Record<string, string>, origin = "http://vdh.localhost:3000") =>
    new NextRequest("http://vdh.localhost:3000/admin/exports/dons", {
      method: "POST",
      headers: { host: "vdh.localhost:3000", origin },
      body: form(valeurs),
    });
  it("une autre origine : refusée, la base n'est pas appelée", async () => {
    expect(
      (
        await exporterDons(
          demande({ du: "2026-11-01", au: "2026-11-30" }, "https://pirate.exemple"),
        )
      ).status,
    ).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("une période invalide ou de plus d'un an : 400", async () => {
    expect((await exporterDons(demande({ du: "2026-11-30", au: "2026-11-01" }))).status).toBe(400);
    expect((await exporterDons(demande({ du: "2025-01-01", au: "2026-11-01" }))).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("la base refuse (rôle) : introuvable", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "42501", message: "refus" } });
    expect((await exporterPresences(demande({ du: "2026-11-01", au: "2026-11-30" }))).status).toBe(
      404,
    );
  });
  it("un fichier .xlsx en pièce jointe, jamais en cache", async () => {
    rpc.mockResolvedValueOnce({ data: [], error: null });
    const r = await exporterDons(demande({ du: "2026-11-01", au: "2026-11-30" }));
    expect(rpc).toHaveBeenCalledWith("export_donations", {
      p_church: EGLISE,
      p_from: "2026-11-01",
      p_to: "2026-11-30",
    });
    expect(r.headers.get("content-type")).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(r.headers.get("content-disposition")).toBe(
      'attachment; filename="dons-2026-11-01-2026-11-30.xlsx"',
    );
    expect(r.headers.get("cache-control")).toBe("no-store");
    const classeur = await lire(Buffer.from(await r.arrayBuffer()));
    expect(classeur.worksheets.map((f) => f.name)).toEqual(["dons.feuille", "dons.totaux"]);
  });
  it("Lot M : les deux exports passent par le client au délai long, jamais par celui des pages (3 s)", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    expect((await exporterDons(demande({ du: "2026-11-01", au: "2026-11-30" }))).status).toBe(200);
    expect((await exporterPresences(demande({ du: "2026-11-01", au: "2026-11-30" }))).status).toBe(
      200,
    );
    expect(getServerSupabaseLong).toHaveBeenCalledTimes(2);
    expect(getServerSupabase).not.toHaveBeenCalled();
  });
});
