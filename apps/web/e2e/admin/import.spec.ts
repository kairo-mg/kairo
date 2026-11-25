import ExcelJS from "exceljs";
import { expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";

// V08-13 · La simulation de l'import des membres : le super admin dépose un fichier Excel FICTIF de 250 lignes (généré
// ici, jamais de vraies personnes) ; le rapport compte les lignes prêtes, rejetées, et dit pourquoi. Rien n'est écrit.
// L'accueil n'a ni le lien ni la page.
const BASE = "http://vdh.localhost:3000";

async function fichierFictif(): Promise<Buffer> {
  const c = new ExcelJS.Workbook();
  const f = c.addWorksheet("Membres");
  f.addRow(["Prénom", "Nom", "Courriel", "Téléphone", "Statut", "Tribu", "Notes internes"]);
  for (let i = 1; i <= 250; i += 1) {
    const n = String(i).padStart(3, "0");
    f.addRow([`Prénom${n}`, `Fictif${n}`, `import-${n}@test.local`, "", "Membre", "Tribu 1", ""]);
  }
  // Six lignes invalides : prénom manquant, courriel invalide, tribu inconnue, doublon, ni courriel ni téléphone,
  // statut inconnu
  f.getRow(3).getCell(1).value = "";
  f.getRow(4).getCell(3).value = "pas-un-courriel";
  f.getRow(5).getCell(6).value = "Tribu inconnue (fictive)";
  f.getRow(6).getCell(3).value = "import-001@test.local";
  f.getRow(7).getCell(3).value = "";
  f.getRow(8).getCell(5).value = "Pèlerin";
  return Buffer.from(await c.xlsx.writeBuffer());
}

test("super admin : simule l'import de 250 lignes fictives", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "ordinateur : un compte à la fois");
  await seConnecterAdmin(page, "superadmin@test.local");
  await page.getByRole("link", { name: "Importer des membres" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Importer des membres" })).toBeVisible();
  await page.getByLabel("Fichier Excel (.xlsx)").setInputFiles({
    name: "membres-fictifs.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: await fichierFictif(),
  });
  await page.getByRole("button", { name: "Simuler l'import" }).click();
  const main = page.getByRole("main");
  await expect(main.getByText("250 lignes lues : 244 prêtes, 6 rejetées.")).toBeVisible();
  await expect(main.getByText("Membres · 244")).toBeVisible();
  await expect(main.getByText("Colonnes ignorées : Notes internes")).toBeVisible();
  await expect(main.getByText("Simulation : rien n'a été enregistré.")).toBeVisible();
  const rejetees = main.getByRole("table");
  await expect(rejetees.locator("tbody tr")).toHaveCount(6);
  await expect(rejetees.getByRole("row", { name: /^3 / })).toContainText("prénom manquant");
  await expect(rejetees.getByRole("row", { name: /^4 / })).toContainText("courriel invalide");
  await expect(rejetees.getByRole("row", { name: /^5 / })).toContainText("tribu inconnue");
  await expect(rejetees.getByRole("row", { name: /^6 / })).toContainText("doublon de la ligne 2");
  await expect(rejetees.getByRole("row", { name: /^7 / })).toContainText(
    "ni courriel ni téléphone",
  );
  await expect(rejetees.getByRole("row", { name: /^8 / })).toContainText("statut inconnu");
  await page.screenshot({ path: `tmp/captures/import-${info.project.name}.png`, fullPage: true });

  // Rien n'a été écrit : la liste des fidèles ne connaît pas ces personnes
  await page.goto(`${BASE}/admin/fideles?q=Fictif001`);
  await expect(page.getByRole("main")).not.toContainText("Prénom001");
});

test("accueil : ni lien ni page d'import", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "ordinateur");
  await seConnecterAdmin(page, "accueil@test.local");
  await expect(page.getByRole("link", { name: "Importer des membres" })).toHaveCount(0);
  const reponse = await page.goto(`${BASE}/admin/import`);
  expect(reponse?.status()).toBe(404);
});
