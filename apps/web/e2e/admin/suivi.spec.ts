import { expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";

// V05-05, V05-06 · « Fidèles à suivre » : réservé au pasteur et au responsable de tribu ; un nouveau venu créé par
// l'accueil y apparaît « à accueillir » ; sa fiche montre l'historique de son statut.
const BASE = "http://vdh.localhost:3000";

test("pasteur : « Fidèles à suivre » depuis le menu ; le média n'y a pas accès", async ({
  page,
  browser,
}, info) => {
  // Deux connexions complètes (double authentification) et une capture pleine page : plus de 30 s sous charge
  test.slow();
  await seConnecterAdmin(page, "pasteur@test.local");
  await page
    .getByRole("navigation", { name: "Administration" })
    .getByRole("link", { name: "Fidèles à suivre" })
    .click();
  await expect(page).toHaveURL(`${BASE}/admin/suivi`);
  await expect(page.getByRole("heading", { level: 1, name: "Fidèles à suivre" })).toBeVisible();
  await expect(page.getByText("Confidentiel", { exact: true })).toBeVisible();
  await page.mouse.move(900, 400);
  await page.screenshot({ path: `tmp/captures/suivi-${info.project.name}.png`, fullPage: true });

  const media = await browser.newPage();
  await seConnecterAdmin(media, "media@test.local");
  expect(
    (await media.goto(`${BASE}/admin/suivi`, { waitUntil: "domcontentloaded" }))?.status(),
  ).toBe(404);
  await media.close();
});

test("un nouveau venu créé par l'accueil est « à accueillir », avec l'historique de son statut", async ({
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop", "crée une fiche partagée : un seul appareil");
  const nom = `Suivi ${Date.now()}`;
  const accueil = await browser.newPage();
  await seConnecterAdmin(accueil, "accueil@test.local");
  await accueil.goto(`${BASE}/admin/fideles/ajouter`, { waitUntil: "domcontentloaded" });
  await accueil.getByLabel("Prénom").fill("Accueil");
  await accueil.getByLabel("Nom", { exact: true }).fill(nom);
  await accueil.getByLabel("La personne a entendu et accepté ce consentement.").check();
  await accueil.getByRole("button", { name: "Créer la fiche", exact: true }).click();
  await expect(
    accueil.getByRole("link", { name: "Ouvrir la fiche et préparer sa carte" }),
  ).toBeVisible();
  await accueil.close();

  const pasteur = await browser.newPage();
  await seConnecterAdmin(pasteur, "pasteur@test.local");
  await pasteur.goto(`${BASE}/admin/suivi?etat=to_welcome`, { waitUntil: "domcontentloaded" });
  const ligne = pasteur.getByRole("row").filter({ hasText: nom });
  await expect(ligne).toContainText("À accueillir");
  await expect(ligne).toContainText("Nouveau venu depuis le");
  // Un nouveau venu n'a pas de « Clore le suivi » (seulement les absences)
  await expect(ligne.getByRole("button", { name: /Clore le suivi/ })).toHaveCount(0);

  await ligne.getByRole("link", { name: `Ouvrir la fiche de Accueil ${nom}` }).click();
  const historique = pasteur.getByRole("region", { name: "Historique du statut" });
  await expect(historique).toContainText("Arrivée : Nouveau venu");
  await expect(historique).toContainText("inscription");
  await pasteur.close();
});
