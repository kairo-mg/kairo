import type { Locator } from "@playwright/test";
import { connecterFidele } from "../connexion-fidele";
import { bandeau, expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";

// V06-11, V06-12 · Critère de la fiche 0.6.0 : « L'équipe média appuie sur "On est en direct" ; les fidèles reçoivent la
// notification et ouvrent la page Direct ». Comptes à part (seed.sql, lot 22), à l'église de Montréal : le direct
// notifie toute l'église et ne doit toucher aucun compte des autres tests. Les liens du direct sont vides au départ
// (décision 21) : le test les saisit, puis les retire à la fin (le test se rejoue sans remise à zéro).
const BASE = "http://vdh.localhost:3000";

test("équipe média : plateformes, « On est en direct », notification et page Direct du fidèle", async ({
  page,
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop", "un compte de chaque côté : un seul appareil");
  test.slow();
  await seConnecterAdmin(page, "direct-media@test.local");
  await page
    .getByRole("navigation", { name: "Administration" })
    .getByRole("link", { name: "Lancer le direct" })
    .click();
  await expect(page).toHaveURL(`${BASE}/admin/direct`);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: "Lancer le direct" })).toBeVisible();

  // Un essai précédent interrompu : direct arrêté et plateformes retirées, pour repartir de l'état du seed
  if (await main.getByRole("button", { name: "Arrêter le direct" }).isVisible()) {
    await main.getByRole("button", { name: "Arrêter le direct" }).click();
    await expect(main.getByRole("button", { name: "Arrêter le direct" })).toHaveCount(0);
  }
  await retirerPlateformes(main);

  // Les plateformes, saisies par l'église
  const ajout = main.getByRole("group", { name: "Ajouter une plateforme" });
  for (const [nom, lien] of [
    ["Facebook", "https://facebook.com/eglise-fictive"],
    ["YouTube", "https://www.youtube.com/@eglise-fictive"],
  ] as const) {
    await ajout.getByLabel("Nom").fill(nom);
    await ajout.getByLabel("Lien (https://…)").fill(lien);
    await ajout.getByRole("button", { name: "Ajouter" }).click();
    await expect(bandeau(page).getByText("Plateforme ajoutée.")).toBeVisible();
    await expect(main.getByRole("checkbox", { name: nom })).toBeChecked();
  }

  // On décoche YouTube : le direct n'est que sur Facebook
  await main.getByRole("checkbox", { name: "YouTube" }).uncheck();
  await page.mouse.move(900, 400);
  await page.screenshot({ path: `tmp/captures/direct-admin-${info.project.name}.png` });
  await main.getByRole("button", { name: "On est en direct" }).click();
  await expect(main.getByRole("status").first()).toContainText("En direct depuis");
  await expect(main.getByRole("status").first()).toContainText("sur Facebook");

  // Le fidèle : la bannière de l'accueil, la page Direct, la notification
  const fidele = await browser.newPage();
  await connecterFidele(fidele, "direct-fidele@test.local");
  const banniere = fidele.getByRole("link", { name: /En direct/ });
  await expect(banniere).toContainText("Le culte est en direct");
  await banniere.click();
  await expect(fidele).toHaveURL(`${BASE}/direct`);
  await expect(fidele.getByRole("heading", { name: "Le culte est en direct" })).toBeVisible();
  const facebook = fidele.getByRole("link", { name: /^Facebook : En direct/ });
  await expect(facebook).toHaveAttribute("href", "https://facebook.com/eglise-fictive");
  await expect(facebook).toHaveAttribute("target", "_blank");
  await expect(fidele.getByRole("link", { name: /^YouTube : Pas en direct/ })).toBeVisible();
  await fidele.screenshot({ path: `tmp/captures/direct-fidele-${info.project.name}.png` });
  await fidele.goto(`${BASE}/notifications`);
  await expect(fidele.getByText("Le culte est en direct sur Facebook.").first()).toBeVisible();

  // Fin du culte : « Arrêter le direct » ; la page Direct le dit
  await main.getByRole("button", { name: "Arrêter le direct" }).click();
  await expect(main.getByRole("button", { name: "On est en direct" })).toBeVisible();
  await fidele.goto(`${BASE}/direct`);
  await expect(fidele.getByRole("heading", { name: "Aucun direct en ce moment" })).toBeVisible();
  await fidele.close();

  // Ménage : les plateformes sont retirées (archivées)
  await retirerPlateformes(main);
});

async function retirerPlateformes(main: Locator) {
  for (const nom of ["Facebook", "YouTube"]) {
    if ((await main.getByText(`Modifier ${nom}`).count()) === 0) continue;
    await main.getByText(`Modifier ${nom}`).click();
    await main.getByRole("button", { name: `Retirer ${nom}` }).click();
    // Lot U · Retirer demande une confirmation
    await main.getByRole("button", { name: `Confirmer : Retirer ${nom}` }).click();
    await expect(main.getByText(`Modifier ${nom}`)).toHaveCount(0);
  }
}

test("l'accueil n'a pas l'écran du direct", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "un seul appareil suffit");
  test.slow();
  await seConnecterAdmin(page, "accueil@test.local");
  expect(
    (await page.goto(`${BASE}/admin/direct`, { waitUntil: "domcontentloaded" }))?.status(),
  ).toBe(404);
});
