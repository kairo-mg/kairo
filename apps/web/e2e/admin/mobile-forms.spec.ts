import type { Page } from "@playwright/test";
import { qrToken, qrWindow } from "../../../../packages/core/src/qr";
import { expect, test } from "../fixtures";

const TEST_KEY = "kairo-local-qr-secret-de-test-0123456789";
const CHURCH = { community: "0a000000-0000-4000-8000-000000000001", slug: "saint-hyacinthe" };
const FIRST_NAME = "Alexandre-Maximilien";
const LAST_NAME = "De la Rivière (fictif)";

async function checkMobileControls(page: Page) {
  const touch = await page.evaluate(
    () => matchMedia("(hover: none) and (pointer: coarse)").matches,
  );
  const width = page.viewportSize()!.width;
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );

  // Une page sans débordement peut encore cacher un contrôle dans un parent : on vérifie aussi leurs limites.
  const controls = page.locator("main input:visible, main select:visible, main button:visible");
  for (const control of await controls.all()) {
    await control.scrollIntoViewIfNeeded();
    const box = await control.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
  }

  // Ce seuil protège les champs éditables du zoom automatique au focus sur Safari iOS.
  // WebKit Linux ne simule pas le clavier iOS : un essai sur le vrai téléphone reste nécessaire.
  const editable = page.locator(
    'main input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):visible, main select:visible',
  );
  for (const field of await editable.all()) {
    const before = await field.boundingBox();
    await field.focus();
    await expect(field).toBeFocused();
    const after = await field.boundingBox();
    expect(before).not.toBeNull();
    expect(after).not.toBeNull();
    // Le navigateur peut défiler pour le clavier, mais le champ ne doit pas changer de dimensions au focus.
    expect(after!.width).toBeCloseTo(before!.width, 2);
    expect(after!.height).toBeCloseTo(before!.height, 2);
    const fontSize = await field.evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).fontSize),
    );
    expect(
      fontSize,
      `Taille lisible du champ ${await field.getAttribute("id")}`,
    ).toBeGreaterThanOrEqual(width < 768 || touch ? 16 : 13);
  }
}

// Le dossier admin permet aussi l'exécution dans le projet tablette, sans aucun accès à l'administration.
// Ces parcours restent avant la création de la fiche et n'envoient aucun courriel.
for (const width of [360, 402, 874]) {
  test(`inscription mobile à ${width} px : champs lisibles, foyer et retour sans perte`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 874 ? 402 : 874 });
    const token = await qrToken(TEST_KEY, CHURCH, qrWindow(Date.now()));
    await page.goto(`http://vdh.localhost:3000/c/saint-hyacinthe?t=${token}`, {
      waitUntil: "domcontentloaded",
    });
    await page.getByRole("link", { name: "Non, créer ma fiche" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Votre fiche" })).toBeFocused();

    await page.getByRole("button", { name: "Continuer" }).click();
    await expect(page.getByLabel("Courriel ou téléphone")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText("Indiquez votre prénom et votre nom.")).toBeVisible();
    await page.getByLabel("Prénom", { exact: true }).fill(FIRST_NAME);
    await page.getByLabel("Nom", { exact: true }).fill(LAST_NAME);
    await page.getByRole("button", { name: "Femme", exact: true }).click();
    await page.getByLabel("Courriel ou téléphone").fill("mobile-fictif@test.local");
    await page.getByLabel("Date de naissance (facultatif)").fill("1990-06-15");
    await page.getByLabel("Comment avez-vous connu l'église ?").selectOption("friend");
    await checkMobileControls(page);
    await page.getByRole("button", { name: "Continuer" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Votre foyer" })).toBeFocused();
    await page.getByRole("switch", { name: "Inscrire aussi mes enfants" }).click();
    await page.getByRole("button", { name: "Ajouter un enfant" }).click();
    await page.getByRole("button", { name: "Continuer" }).click();
    await expect(page.getByText("Indiquez son prénom.")).toHaveCount(2);
    const firstNames = page.getByLabel("Prénom", { exact: true });
    const birthDates = page.getByLabel("Date de naissance", { exact: true });
    await firstNames.nth(0).fill("Marie-Alexandrine");
    await firstNames.nth(1).fill("Jean-Christophe");
    await birthDates.nth(0).fill("2020-02-15");
    await birthDates.nth(1).fill("2022-09-20");
    await checkMobileControls(page);

    await page.getByRole("button", { name: "Retour à l'étape précédente" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Votre fiche" })).toBeFocused();
    await expect(page.getByLabel("Prénom", { exact: true })).toHaveValue(FIRST_NAME);
    await expect(page.getByLabel("Nom", { exact: true })).toHaveValue(LAST_NAME);
    await expect(page.getByLabel("Date de naissance (facultatif)")).toHaveValue("1990-06-15");
    await page.getByRole("button", { name: "Continuer" }).click();
    await expect(firstNames.nth(0)).toHaveValue("Marie-Alexandrine");
    await expect(firstNames.nth(1)).toHaveValue("Jean-Christophe");
    await expect(birthDates.nth(0)).toHaveValue("2020-02-15");
    await expect(birthDates.nth(1)).toHaveValue("2022-09-20");
    await checkMobileControls(page);
    if (width === 402) {
      await expect(page).toHaveScreenshot("inscription-foyer-mobile.png", { fullPage: true });
    }
  });

  test(`connexion mobile à ${width} px : champ lisible sans envoi`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 874 ? 402 : 874 });
    await page.goto("http://vdh.localhost:3000/connexion", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { level: 1, name: "Se connecter" })).toBeVisible();
    await page.locator('input[name="email"]').fill("adresse-longue-fictive@test.local");
    await checkMobileControls(page);
    await page.goto("http://vdh.localhost:3000/admin/connexion", { waitUntil: "domcontentloaded" });
    await expect(page.getByLabel("Mot de passe", { exact: true })).toBeVisible();
    await checkMobileControls(page);
  });
}
