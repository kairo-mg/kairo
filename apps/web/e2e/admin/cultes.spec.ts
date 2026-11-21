import { expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";
test.describe.configure({ mode: "serial" });

test("cultes : un écran accessible sur chaque appareil", async ({ page }) => {
  await seConnecterAdmin(page, "adjoint@test.local");
  await page.goto("http://vdh.localhost:3000/admin/cultes");
  await expect(
    page.getByRole("heading", { name: "Cultes et événements", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Types de cultes", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("créer huit occurrences, modifier un culte puis arrêter sa série", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "modifie les données partagées sur un seul appareil");
  await seConnecterAdmin(page, "superadmin@test.local");
  await page.goto("http://vdh.localhost:3000/admin/cultes");
  await page.mouse.move(900, 500);
  await expect(page).toHaveScreenshot("admin-cultes-vide.png");
  const name = "Célébration (fictif)";
  const types = page.getByRole("heading", { name: "Types de cultes", exact: true }).locator("..");
  await types.getByLabel("Nom du type").fill(name);
  await types.getByRole("button", { name: "Ajouter le type", exact: true }).click();
  const creation = page.getByRole("heading", { name: "Nouveau culte", exact: true }).locator("..");
  await creation.getByLabel("Titre", { exact: true }).fill(name);
  await creation.getByLabel("Date et heure", { exact: true }).fill("2027-03-07T10:00");
  await creation.getByLabel("Lieu", { exact: true }).fill("Salle (fictif)");
  await creation.getByRole("combobox", { name: "Répétition", exact: true }).selectOption("weekly");
  await creation.getByRole("button", { name: "Publier le culte", exact: true }).click();
  const upcoming = page
    .getByRole("heading", { name: "Cultes en cours et à venir", exact: true })
    .locator("..");
  await expect(upcoming.getByRole("heading", { name, exact: true })).toHaveCount(8);
  await page.locator("#contenu").evaluate((element) => element.scrollTo(0, 0));
  await expect(page).toHaveScreenshot("admin-cultes.png");
  const first = upcoming.getByRole("listitem").first();
  await first.getByText("Modifier", { exact: true }).click();
  await first.getByLabel("Titre", { exact: true }).fill(`${name} corrigé`);
  await first.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(first.getByRole("heading", { name: `${name} corrigé`, exact: true })).toBeVisible();
  await first.getByText("Archiver", { exact: true }).click();
  await first.getByLabel("Arrêter aussi la série", { exact: false }).check();
  await first.getByRole("button", { name: "Confirmer l’archivage", exact: true }).click();
  await expect(upcoming.getByRole("listitem")).toHaveCount(0);
  // Le nom est unique à ce passage : l'archivage laisse l'état actif initial intact.
  const row = types.getByRole("listitem").filter({ has: page.locator(`input[value="${name}"]`) });
  await row.getByText("Archiver", { exact: true }).click();
  await row.getByRole("button", { name: "Confirmer l’archivage", exact: true }).click();
  await expect(types.getByRole("listitem")).toHaveCount(0);
});

