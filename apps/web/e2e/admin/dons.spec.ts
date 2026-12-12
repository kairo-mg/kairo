import { expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";

// V07-01 · Les catégories de dons et les modes de paiement (décision 21 : saisis par l'église). Le trésorier ajoute,
// renomme et retire une catégorie et un mode (le test se rejoue : il retire ce qu'il a ajouté) ; l'accueil n'y a pas accès.
const BASE = "http://vdh.localhost:3000";

test("trésorier : catégories de dons et modes de paiement", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "un compte : un seul appareil");
  await seConnecterAdmin(page, "tresorier@test.local");
  await page
    .getByRole("navigation", { name: "Administration" })
    .getByRole("link", { name: "Dons" })
    .click();
  await expect(page).toHaveURL(`${BASE}/admin/dons`);
  const main = page.getByRole("main");
  const categories = main.getByRole("region", { name: "Catégories de dons" });
  for (const nom of ["Dîme", "Offrande", "Missions", "Construction"]) {
    await expect(categories.getByText(nom, { exact: true })).toBeVisible();
  }
  await expect(main.getByRole("region", { name: "Modes de paiement" })).toContainText(
    "Virement Interac",
  );

  // Ajouter « Jeunesse (e2e) », la renommer, la retirer
  const ajout = categories.getByRole("group", { name: "Ajouter une catégorie" });
  await ajout.getByLabel("Nom").fill("Jeunesse (e2e)");
  await ajout.getByRole("button", { name: "Ajouter la catégorie" }).click();
  await expect(categories.getByText("Jeunesse (e2e)", { exact: true })).toBeVisible();
  // Un doublon (casse différente) : refusé
  await ajout.getByLabel("Nom").fill("dîme");
  await ajout.getByRole("button", { name: "Ajouter la catégorie" }).click();
  await expect(categories.getByText("Ce nom existe déjà.")).toBeVisible();

  await categories.getByText("Modifier Jeunesse (e2e)").click();
  const ligne = categories.getByRole("listitem").filter({ hasText: "Jeunesse (e2e)" });
  await ligne.getByLabel("Nom").fill("Jeunes (e2e)");
  await ligne.getByRole("button", { name: "Enregistrer" }).click();
  await expect(categories.getByText("Jeunes (e2e)", { exact: true })).toBeVisible();
  await page.screenshot({
    path: `tmp/captures/admin-dons-${info.project.name}.png`,
    fullPage: true,
  });
  // Le panneau « Modifier » reste ouvert après l'enregistrement : l'ouvrir seulement s'il est fermé
  const retirer = categories.getByRole("button", { name: "Retirer Jeunes (e2e)" });
  if (!(await retirer.isVisible())) await categories.getByText("Modifier Jeunes (e2e)").click();
  await retirer.click();
  // Lot U · Retirer demande une confirmation : rien ne part sur un seul clic
  await categories.getByRole("button", { name: "Confirmer : Retirer Jeunes (e2e)" }).click();
  await expect(categories.getByText("Jeunes (e2e)", { exact: true })).toHaveCount(0);
});

test("l'accueil n'a pas accès aux dons, même par l'adresse", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "un compte : un seul appareil");
  await seConnecterAdmin(page, "accueil@test.local");
  await expect(
    page.getByRole("navigation", { name: "Administration" }).getByRole("link", { name: "Dons" }),
  ).toHaveCount(0);
  const reponse = await page.goto(`${BASE}/admin/dons`);
  expect(reponse?.status()).toBe(404);
});
