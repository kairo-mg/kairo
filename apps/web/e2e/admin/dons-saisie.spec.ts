import ExcelJS from "exceljs";
import { readFile } from "node:fs/promises";
import { bandeau, expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";

// V07-04, V07-09 · Critères de la fiche 0.7.0 : « Le trésorier saisit les quêtes d'un culte par catégorie et un don
// nominatif » ; « Les exports Excel s'ouvrent… ; chaque export est journalisé ». Compte à part (seed.sql, lot 29) :
// dons-tresorier@, trésorier à Montréal ; les cultes passés de Montréal (lot 25) ; le donateur « Lumière Test ».
const BASE = "http://vdh.localhost:3000";

test("trésorier : quêtes d'un culte, don nominatif, registre, export Excel journalisé", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "un compte : un seul appareil");
  test.slow();
  await seConnecterAdmin(page, "dons-tresorier@test.local");
  await page.goto(`${BASE}/admin/dons`);
  const main = page.getByRole("main");

  // Les quêtes du culte le plus récent : Dîme 450, Offrande 125,75 (Comptant)
  const quetes = main.getByRole("region", { name: "Quêtes d'un culte" });
  await expect(quetes.getByLabel("Culte")).toContainText("Culte du dimanche (fictif)");
  await quetes.getByLabel("Dîme").fill("450");
  await quetes.getByLabel("Offrande").fill("125,75");
  await quetes.getByRole("button", { name: "Enregistrer les quêtes" }).click();
  await expect(bandeau(page).getByText("Quêtes enregistrées.")).toBeVisible();

  // Un montant faux : refusé
  await quetes.getByLabel("Dîme").fill("12,345");
  await quetes.getByRole("button", { name: "Enregistrer les quêtes" }).click();
  await expect(quetes.getByText("Vérifiez les montants", { exact: false })).toBeVisible();

  // Le don nominatif : chercher le donateur, puis 100,00
  const nominatif = main.getByRole("region", { name: "Don nominatif" });
  await nominatif.getByLabel("Nom du donateur").fill("Lumière");
  await nominatif.getByRole("button", { name: "Chercher" }).click();
  await expect(page).toHaveURL(/donateur=Lumi/);
  await expect(nominatif.getByLabel("Lumière Test")).toBeChecked();
  await nominatif.getByLabel("Montant").fill("100");
  await nominatif.getByRole("button", { name: "Enregistrer le don" }).click();
  await expect(bandeau(page).getByText("Don enregistré.")).toBeVisible();

  // Le registre : le donateur est visible pour le trésorier ; les totaux par catégorie
  const registre = main.getByRole("region", { name: "Registre et totaux" });
  await page.reload();
  await expect(registre.getByRole("cell", { name: "Lumière Test" }).first()).toBeVisible();
  await expect(registre.getByRole("table", { name: "Totaux par catégorie" })).toContainText("Dîme");
  await page.screenshot({
    path: `tmp/captures/admin-dons-saisie-${info.project.name}.png`,
    fullPage: true,
  });

  // L'export Excel des dons, journalisé
  await page
    .getByRole("navigation", { name: "Administration" })
    .getByRole("link", { name: "Exports" })
    .click();
  await expect(page).toHaveURL(`${BASE}/admin/exports`);
  await expect(main.getByRole("region", { name: "Présences" })).toHaveCount(0);
  const [telechargement] = await Promise.all([
    page.waitForEvent("download"),
    main.getByRole("button", { name: "Exporter les dons" }).click(),
  ]);
  expect(telechargement.suggestedFilename()).toMatch(
    /^dons-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.xlsx$/,
  );
  const classeur = new ExcelJS.Workbook();
  await classeur.xlsx.load(new Uint8Array(await readFile((await telechargement.path())!)).buffer);
  const dons = classeur.getWorksheet("Dons")!;
  expect(dons.getRow(1).getCell(8).value).toBe("Donateur");
  const valeurs = dons.getSheetValues().flat().map(String);
  expect(valeurs).toContain("Lumière Test");
  expect(valeurs).toContain("450");
  expect(classeur.getWorksheet("Totaux")).toBeDefined();
  await page.reload();
  await expect(main.getByRole("region", { name: "Derniers exports" })).toContainText("Dons · du");

  // Retirer le don nominatif saisi (le test se rejoue)
  await page.goto(`${BASE}/admin/dons`);
  await registre
    .getByRole("button", { name: /^Retirer le don de 100,00/ })
    .first()
    .click();
  // Lot U · Retirer demande une confirmation
  await registre.getByRole("button", { name: /^Confirmer : Retirer le don de 100,00/ }).click();
  await expect(bandeau(page).getByText("Don retiré.")).toBeVisible();
});

test("pasteur (adjoint) : export Excel des présences ; il ne voit aucun don nominatif", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "un compte : un seul appareil");
  await seConnecterAdmin(page, "adjoint@test.local");
  await page.goto(`${BASE}/admin/exports`);
  const main = page.getByRole("main");
  const [telechargement] = await Promise.all([
    page.waitForEvent("download"),
    main.getByRole("button", { name: "Exporter les présences" }).click(),
  ]);
  const classeur = new ExcelJS.Workbook();
  await classeur.xlsx.load(new Uint8Array(await readFile((await telechargement.path())!)).buffer);
  expect(classeur.getWorksheet("Présences")!.getRow(1).values).toEqual([
    undefined,
    "Date",
    "Heure",
    "Culte",
    "Prénom",
    "Nom",
    "Pointage",
    "Statut",
    "Visiteur",
  ]);
  await page.goto(`${BASE}/admin/dons`);
  await expect(main.getByRole("region", { name: "Quêtes d'un culte" })).toHaveCount(0);
  await expect(
    main.getByText("Les dons nominatifs sont comptés dans les totaux", { exact: false }),
  ).toBeVisible();
});
