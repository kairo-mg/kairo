import { bandeau, expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";

// V07-12 · Le mode formation (planche v1.6), avec des comptes à part à Montréal (seed.sql) :
//   - formation-admin@ (super admin) l'ouvre depuis Paramètres : bandeau doré partout, étiquette « FORMATION » ;
//   - il ajoute formation-equipe@ (un compte, aucun rôle : choix b) comme accueil de formation ;
//   - « Quitter le mode formation » ramène à l'église réelle, sans bandeau ;
//   - formation-equipe@ entre alors dans l'administration : la formation seulement, bandeau compris.
// Rejouable : l'ouverture et l'ajout ne créent rien en double.
const BASE = "http://vdh.localhost:3000";
const BANDEAU =
  "Mode formation : données fictives. Rien de ce que vous faites ici ne touche l’église réelle.";

test("ouvrir le mode formation, y ajouter son équipe, le quitter", async ({
  page,
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop", "des comptes à part : un seul appareil");
  test.slow();
  await seConnecterAdmin(page, "formation-admin@test.local");
  await expect(page.getByText(BANDEAU)).toHaveCount(0);

  // Ouvrir depuis Paramètres
  await page.goto(`${BASE}/admin/parametres`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Ouvrir le mode formation" }).click();
  await expect(page).toHaveURL(`${BASE}/admin?espace=formation`);
  await expect(page.getByText(BANDEAU)).toBeVisible();
  await expect(page.getByText("Mode formation : données fictives.", { exact: true })).toBeVisible();
  await expect(page.getByText("FORMATION", { exact: true })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Église active" })).toHaveValue(/.+/);
  await expect(
    page.getByRole("option", { name: "Mode formation (données fictives)" }),
  ).toBeAttached();

  // Le bandeau reste sur les autres pages ; les fiches sont fictives
  await page.goto(`${BASE}/admin/fideles`, { waitUntil: "domcontentloaded" });
  await expect(page.getByText(BANDEAU)).toBeVisible();
  await expect(
    page.getByText("Aline Fictif").or(page.getByText("Fictif Aline")).first(),
  ).toBeVisible();

  // Ajouter l'équipe
  await page.goto(`${BASE}/admin/parametres`, { waitUntil: "domcontentloaded" });
  const equipe = page.getByRole("region", { name: "Équipe de formation" });
  // Au deuxième passage, l'option dit aussi « (déjà : Accueil) » : on la choisit par son début
  const personne = equipe.getByLabel("Personne");
  const valeur = await personne
    .locator("option", { hasText: /^Formation Equipe/ })
    .getAttribute("value");
  await personne.selectOption(valeur ?? "");
  await equipe.getByLabel("Rôle dans la formation").selectOption({ label: "Accueil" });
  await equipe.getByRole("button", { name: "Ajouter à la formation" }).click();
  await expect(bandeau(page).getByText("Ajouté à l’équipe de formation.")).toBeVisible();

  // Quitter
  await page.getByRole("button", { name: "Quitter le mode formation" }).click();
  await expect(page).toHaveURL(`${BASE}/admin?espace=reelle`);
  await expect(
    page.getByText("Retour à l’église réelle : Vases d'honneur Montréal.", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(BANDEAU)).toHaveCount(0);
  await expect(page.getByText("ÉGLISE RÉELLE", { exact: true })).toBeVisible();

  // Le membre ajouté n'administre que la formation
  const autre = await browser.newContext();
  try {
    const equipier = await autre.newPage();
    await seConnecterAdmin(equipier, "formation-equipe@test.local");
    await expect(equipier.getByText(BANDEAU)).toBeVisible();
    await expect(equipier.getByText("FORMATION", { exact: true })).toBeVisible();
  } finally {
    await autre.close();
  }
});
