import path from "node:path";
import { bandeau, expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";

// V03-08, V03-09, V03-12 · La liste des fidèles, la fiche, l'assignation de la tribu ; chacun voit son périmètre.
// seed.sql : fidele@ (ae…09) dans « Tribu 1 », media@ (ae…08) dans « Tribu 2 », tribu@ responsable de « Tribu 1 ».

test("pasteur : la liste, la recherche, le filtre par tribu, puis la fiche", async ({
  page,
}, info) => {
  await seConnecterAdmin(page, "pasteur@test.local");
  await page
    .getByRole("navigation", { name: "Administration" })
    .getByRole("link", { name: "Fidèles", exact: true })
    .click();
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin/fideles");
  await page.mouse.move(900, 400);
  const tableau = page.getByRole("table");
  await expect(tableau.getByRole("link", { name: "Fidèle Test" })).toBeVisible();
  // Lot D3 · Les colonnes de la planche : la dernière présence, et le suivi pour le pasteur
  await expect(tableau.getByRole("columnheader", { name: "Dernière présence" })).toBeVisible();
  await expect(tableau.getByRole("columnheader", { name: "Suivi" })).toBeVisible();
  if (info.project.name === "desktop")
    await expect(page).toHaveScreenshot("admin-fideles.png", {
      stylePath: path.join(__dirname, "captures", "fideles-sans-donnees.css"),
    });

  // Recherche, sans accent ni majuscule
  await page.getByLabel("Rechercher un nom").fill("fidele");
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/q=fidele/);
  // « fidele » : « Fidèle Test » et « Fidèle Connexion » (connexion@), personne d'autre
  await expect(tableau.getByRole("link", { name: "Fidèle Test" })).toBeVisible();
  await expect(tableau.getByRole("link", { name: "Fidèle Connexion" })).toBeVisible();
  await expect(tableau.getByRole("link", { name: "Pasteur Test" })).toHaveCount(0);

  // Filtre par tribu (« Tribu 2 » : media@, qu'aucun autre test ne déplace)
  await page.getByLabel("Rechercher un nom").fill("");
  await page.getByLabel("Tribu").selectOption({ label: "Tribu 2" });
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(tableau.getByRole("link", { name: "Média Test" })).toBeVisible();
  await expect(tableau.getByRole("link", { name: "Fidèle Test" })).toHaveCount(0);

  // La fiche
  await tableau.getByRole("link", { name: "Média Test" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Média Test" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Tribu et départements" })).toContainText(
    "Tribu 2",
  );
});

test("accueil : il assigne une tribu depuis la fiche, puis la retire", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "change une adhésion partagée : un seul appareil");
  await seConnecterAdmin(page, "accueil@test.local");
  // connexion@ (ae…01), sans tribu : aucun autre test ne compte sur elle ici
  await page.goto("http://vdh.localhost:3000/admin/fideles/ae000000-0000-4000-8000-000000000001");
  const groupes = page
    .locator("form")
    .filter({ has: page.getByRole("button", { name: "Assigner la tribu" }) });
  await groupes.getByLabel("Tribu à attribuer").selectOption({ label: "Tribu 3" });
  await groupes.getByRole("button", { name: "Assigner la tribu" }).click();
  await expect(bandeau(page).getByText("Tribu enregistrée.")).toBeVisible();
  await expect(groupes.getByRole("button", { name: "Assigner la tribu" })).toBeEnabled();
  await expect(page.getByRole("region", { name: "Tribu et départements" })).toHaveCount(0);
  // Remis en place : sans tribu
  await groupes.getByLabel("Tribu à attribuer").selectOption({ label: "Sans tribu" });
  await groupes.getByRole("button", { name: "Assigner la tribu" }).click();
  await expect(bandeau(page).getByText("Tribu enregistrée.")).toBeVisible();
  await expect(groupes.getByRole("button", { name: "Assigner la tribu" })).toBeEnabled();
});

test("responsable de tribu : SA tribu seulement ; la fiche d'une autre tribu est introuvable", async ({
  page,
}) => {
  await seConnecterAdmin(page, "tribu@test.local");
  await page.goto("http://vdh.localhost:3000/admin/fideles");
  const tableau = page.getByRole("table");
  await expect(tableau.getByRole("link", { name: "Fidèle Test" })).toBeVisible();
  await expect(tableau.getByRole("link", { name: "Média Test" })).toHaveCount(0);
  await expect(tableau.getByRole("link", { name: "Pasteur Test" })).toHaveCount(0);
  // Pas de bouton d'assignation : il ne s'ouvrirait pas d'autres fiches
  await tableau.getByRole("link", { name: "Fidèle Test" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Fidèle Test" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Assigner la tribu" })).toHaveCount(0);
  // La fiche de media@ (Tribu 2), par son adresse : introuvable
  const reponse = await page.goto(
    "http://vdh.localhost:3000/admin/fideles/ae000000-0000-4000-8000-000000000008",
  );
  expect(reponse?.status()).toBe(404);
});

// V03-05 · seed.sql : le foyer de fidele@ (ae…09) et son enfant « Enfant Test » (ae000002…01, 7 ans, sans compte)
test("accueil : fiche limitée aux noms et contacts, sans foyer ni naissance", async ({ page }) => {
  await seConnecterAdmin(page, "accueil@test.local");
  await page.goto("http://vdh.localhost:3000/admin/fideles/ae000000-0000-4000-8000-000000000009");
  await expect(page.getByRole("heading", { level: 1, name: "Fidèle Test" })).toBeVisible();
  await expect(page.getByText("fidele@test.local", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Foyer" })).toHaveCount(0);
  await expect(page.getByText("Enfant Test", { exact: true })).toHaveCount(0);
  await expect(page.getByText(/7 ans|Donné par Fidèle/)).toHaveCount(0);
  await page.goto("http://vdh.localhost:3000/admin/fideles/ae000002-0000-4000-8000-000000000001");
  await expect(page.getByRole("heading", { level: 1, name: "Enfant Test" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Foyer" })).toHaveCount(0);
  await expect(page.getByText(/7 ans|Donné par Fidèle/)).toHaveCount(0);
});
