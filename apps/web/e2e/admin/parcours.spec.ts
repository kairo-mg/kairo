import { bandeau, expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";

// V05-08, V05-09 · « Statuts et parcours » : le pasteur principal règle les étapes exigées ; sur la fiche d'un nouveau
// venu, le pasteur note une étape franchie. L'officialisation (assemblée -> membre) est vérifiée par pgTAP et Vitest :
// aucune donnée de test n'est à l'assemblée, et ce statut ne se donne pas depuis un écran (passage automatique).
const BASE = "http://vdh.localhost:3000";

test("pasteur : « Statuts et parcours » depuis le menu ; le média n'y a pas accès", async ({
  page,
  browser,
}, info) => {
  // Deux connexions complètes (double authentification) et une capture pleine page : plus de 30 s sous charge
  test.slow();
  await seConnecterAdmin(page, "pasteur@test.local");
  await page
    .getByRole("navigation", { name: "Administration" })
    .getByRole("link", { name: "Statuts et parcours" })
    .click();
  await expect(page).toHaveURL(`${BASE}/admin/statuts`);
  await expect(page.getByRole("heading", { level: 1, name: "Statuts et parcours" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Assemblée" })).toContainText(
    "Automatique après trois mois et une présence",
  );
  const devenir = page.getByRole("region", { name: "Devenir membre" });
  await expect(devenir.getByRole("switch")).toHaveCount(4);
  await page.mouse.move(900, 400);
  await page.screenshot({ path: `tmp/captures/statuts-${info.project.name}.png`, fullPage: true });

  const media = await browser.newPage();
  await seConnecterAdmin(media, "media@test.local");
  expect(
    (await media.goto(`${BASE}/admin/statuts`, { waitUntil: "domcontentloaded" }))?.status(),
  ).toBe(404);
  await media.close();
});

test("le baptême devient exigé ; le pasteur le note sur la fiche d'un nouveau venu", async ({
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop", "change un réglage partagé : un seul appareil");
  const nom = `Parcours ${Date.now()}`;
  const accueil = await browser.newPage();
  await seConnecterAdmin(accueil, "accueil@test.local");
  await accueil.goto(`${BASE}/admin/fideles/ajouter`, { waitUntil: "domcontentloaded" });
  await accueil.getByLabel("Prénom").fill("Nouveau");
  await accueil.getByLabel("Nom", { exact: true }).fill(nom);
  await accueil.getByLabel("La personne a entendu et accepté ce consentement.").check();
  await accueil.getByRole("button", { name: "Créer la fiche", exact: true }).click();
  const lien = accueil.getByRole("link", { name: "Ouvrir la fiche et préparer sa carte" });
  await expect(lien).toBeVisible();
  const fiche = await lien.getAttribute("href");
  await accueil.close();

  const pasteur = await browser.newPage();
  await seConnecterAdmin(pasteur, "pasteur@test.local");
  await pasteur.goto(`${BASE}/admin/statuts`, { waitUntil: "domcontentloaded" });
  const devenir = pasteur.getByRole("region", { name: "Devenir membre" });
  const bapteme = devenir.getByRole("switch", { name: /Baptême/ });
  try {
    await bapteme.check();
    await devenir.getByRole("button", { name: "Enregistrer les étapes" }).click();
    await expect(bandeau(pasteur).getByText("Étapes enregistrées.")).toBeVisible();

    await pasteur.goto(`${BASE}${fiche}`, { waitUntil: "domcontentloaded" });
    const parcours = pasteur.getByRole("region", { name: "Parcours vers membre" });
    const ligne = parcours.getByRole("listitem").filter({ hasText: "Baptême" });
    await expect(ligne).toContainText("Exigée · À faire");
    await ligne.getByRole("button", { name: "Noter « Baptême » comme franchie" }).click();
    await expect(ligne).toContainText("Exigée · Franchie le");
    // Un nouveau venu ne s'officialise pas (il faut d'abord être à l'assemblée)
    await expect(parcours.getByRole("button", { name: "Officialiser comme membre" })).toHaveCount(
      0,
    );
  } finally {
    // Remis en place : aucune étape exigée par ce test
    await pasteur.goto(`${BASE}/admin/statuts`, { waitUntil: "domcontentloaded" });
    await bapteme.uncheck();
    await devenir.getByRole("button", { name: "Enregistrer les étapes" }).click();
    await expect(bandeau(pasteur).getByText("Étapes enregistrées.")).toBeVisible();
    await pasteur.close();
  }
});
