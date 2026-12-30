import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

// Pages de connexion (fidèle et administration) : le texte suit le mode choisi, « Mot de passe oublié ? », « Pas encore
// inscrit ? », le bouton « Afficher le mot de passe », le pied de page légal (Confidentialité, Conditions, Kaïro) et
// les pages légales provisoires, publiques. Aucun débordement horizontal, sur chaque appareil.
const BASE = "http://vdh.localhost:3000";

async function sansDebordement(page: Page) {
  const largeurs = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    ecran: document.documentElement.clientWidth,
  }));
  expect(largeurs.page, "aucun défilement horizontal").toBeLessThanOrEqual(largeurs.ecran);
}

test("connexion des fidèles : aide selon le mode, mot de passe affiché à la demande, pied de page légal", async ({
  page,
}) => {
  await page.goto(`${BASE}/connexion`);
  await expect(
    page.getByText("Nous vous envoyons un code de connexion par courriel."),
  ).toBeVisible();
  await expect(page.getByText("Pas encore inscrit ?", { exact: false })).toBeVisible();
  await sansDebordement(page);

  await page.getByRole("button", { name: "Me connecter avec mon mot de passe" }).click();
  await expect(
    page.getByText("Avec votre courriel ou votre numéro de téléphone", { exact: false }),
  ).toBeVisible();
  await expect(page.getByText("Nous vous envoyons un code de connexion par courriel.")).toHaveCount(
    0,
  );
  const motDePasse = page.getByLabel("Mot de passe", { exact: true });
  await motDePasse.fill("un cantique au matin");
  await expect(motDePasse).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Afficher le mot de passe" }).click();
  await expect(motDePasse).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Masquer le mot de passe" }).click();
  await expect(motDePasse).toHaveAttribute("type", "password");
  await page.getByText("Mot de passe oublié ?").click();
  await expect(
    page.getByText("Sans courriel : l'accueil de l'église vous aidera.", { exact: false }),
  ).toBeVisible();
  await sansDebordement(page);

  const pied = page.getByRole("navigation", { name: "Informations légales" });
  await expect(page.getByText("Propulsé par Kaïro")).toBeVisible();
  await pied.getByRole("link", { name: "Confidentialité" }).click();
  await expect(page).toHaveURL(`${BASE}/confidentialite`);
  await expect(page.getByRole("heading", { level: 1, name: "Confidentialité" })).toBeVisible();
  await expect(
    page.getByText("Version proposée, en attente d'adoption", { exact: false }),
  ).toBeVisible();
  // Le sommaire mène à chaque section ; les fournisseurs hors du Canada sont nommés
  await page
    .getByRole("navigation", { name: "Sur cette page" })
    .getByRole("link", { name: /fournisseurs/ })
    .click();
  await expect(page).toHaveURL(`${BASE}/confidentialite#fournisseurs`);
  await expect(
    page.getByText("depuis l'Irlande (Union européenne)", { exact: false }),
  ).toBeVisible();
  await sansDebordement(page);
  await page
    .getByRole("navigation", { name: "Informations légales" })
    .getByRole("link", { name: "Conditions d'utilisation" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Conditions d'utilisation" }),
  ).toBeVisible();
  await sansDebordement(page);
});

test("connexion de l'administration : mot de passe oublié, afficher, pied de page légal", async ({
  page,
}) => {
  await page.goto(`${BASE}/admin/connexion`);
  await page.getByText("Mot de passe oublié ?").click();
  await expect(page.getByRole("link", { name: "Recevoir un code par courriel" })).toHaveAttribute(
    "href",
    "/connexion",
  );
  const motDePasse = page.getByLabel("Mot de passe", { exact: true });
  await motDePasse.fill("x");
  await page.getByRole("button", { name: "Afficher le mot de passe" }).click();
  await expect(motDePasse).toHaveAttribute("type", "text");
  await expect(
    page
      .getByRole("navigation", { name: "Informations légales" })
      .getByRole("link", { name: "Confidentialité" }),
  ).toBeVisible();
  await sansDebordement(page);
});
