import { expect, test } from "./fixtures";
import { seConnecterAdmin } from "./admin/aides";
import { connecterFidele } from "./connexion-fidele";

// Visite guidée des boutons (hors plan, avant le gel). Les fixtures marquent la visite comme vue sur l'appareil (pour
// ne gêner aucun autre test) : on l'ouvre ici par ?visite=1, comme le lien « Revoir la visite guidée ».
//   - Fidèle (visite-fidele@, seed.sql) : la carte, le bouton mis en lumière, Précédent, Échap, puis la revoir depuis
//     les réglages jusqu'à « Terminer ».
//   - Administration (fiches-pasteur@) : la carte, le menu mis en lumière, la revoir depuis le menu du compte.
const BASE = "http://vdh.localhost:3000";

test("visite de l'espace fidèle : étapes, mise en lumière, Échap, la revoir", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "iphone",
    "un téléphone suffit (un compte, une connexion par code)",
  );
  await connecterFidele(page, "visite-fidele@test.local");

  await page.goto(`${BASE}/?visite=1`);
  const bienvenue = page.getByRole("dialog", { name: "Bienvenue !" });
  await expect(bienvenue).toBeVisible();
  await expect(bienvenue).toBeFocused();
  await expect(bienvenue.getByText(/^Étape 1 sur \d+$/)).toBeVisible();
  // L'adresse perd ?visite=1 : un rechargement ne la rouvre pas
  await expect(page).toHaveURL(`${BASE}/`);

  await bienvenue.getByRole("button", { name: "Suivant" }).click();
  await expect(page.getByRole("dialog", { name: "Pointer ma présence" })).toBeVisible();
  await expect(page.locator('[data-visite="fidele-presence"]')).toHaveAttribute(
    "data-visite-actif",
  );
  await page.getByRole("button", { name: "Précédent" }).click();
  await expect(bienvenue).toBeVisible();
  await expect(page.locator("[data-visite-actif]")).toHaveCount(0);

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // La revoir depuis les réglages, jusqu'au bout
  await page.goto(`${BASE}/moi/reglages`);
  await page.getByRole("link", { name: /Revoir la visite guidée/ }).click();
  await expect(page.getByRole("dialog", { name: "Bienvenue !" })).toBeVisible();
  for (let i = 0; i < 10; i++) {
    const terminer = page.getByRole("button", { name: "Terminer" });
    if (await terminer.isVisible()) break;
    await page.getByRole("button", { name: "Suivant" }).click();
  }
  await expect(page.getByRole("dialog", { name: "C'est tout !" })).toBeVisible();
  await page.getByRole("button", { name: "Terminer" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("[data-visite-actif]")).toHaveCount(0);
});

test("visite de l'administration : le menu mis en lumière, la revoir depuis le compte", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "un parcours d'administration suffit");
  await seConnecterAdmin(page, "fiches-pasteur@test.local");

  await page.goto(`${BASE}/admin?visite=1`);
  const bienvenue = page.getByRole("dialog", { name: "Bienvenue dans l'administration" });
  await expect(bienvenue).toBeVisible();
  await bienvenue.getByRole("button", { name: "Suivant" }).click();
  await expect(page.getByRole("dialog", { name: "Le menu" })).toBeVisible();
  await expect(page.locator('[data-visite-lien="/admin"]')).toHaveAttribute("data-visite-actif");
  await page.getByRole("button", { name: "Passer" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: /^Mon compte :/ }).click();
  await page.getByRole("link", { name: "Revoir la visite guidée" }).click();
  await expect(page.getByRole("dialog", { name: "Bienvenue dans l'administration" })).toBeVisible();
});
